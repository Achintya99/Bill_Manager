import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  deleteDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "./firebase";
import {
  DEFAULT_CATEGORIES,
  type AppSettings,
  type Bill,
  type BillItem,
  type Category,
  type ExportPayload,
} from "./types";
import { normalizeItemName } from "./grouping";
import { sumAmounts } from "./scan";

/** How long a save waits for the server before treating the bill as saved on the phone (synced later). */
const SYNC_WAIT_MS = 5000;

function requireDb() {
  if (!db) {
    throw new Error("Firebase is not initialized.");
  }
  return db;
}

function userCol(uid: string, name: "bills" | "items" | "categories" | "settings") {
  return collection(requireDb(), "users", uid, name);
}

export async function getCategories(uid: string): Promise<Category[]> {
  const snap = await getDocs(userCol(uid, "categories"));
  if (snap.empty) {
    const batch = writeBatch(requireDb());
    for (const cat of DEFAULT_CATEGORIES) {
      batch.set(doc(userCol(uid, "categories"), cat.id), cat);
    }
    await batch.commit();
    return DEFAULT_CATEGORIES;
  }
  return snap.docs.map((d) => d.data() as Category);
}

export async function saveCategory(uid: string, category: Category): Promise<void> {
  await setDoc(doc(userCol(uid, "categories"), category.id), category);
}

export async function deleteCategory(uid: string, categoryId: string): Promise<void> {
  await deleteDoc(doc(userCol(uid, "categories"), categoryId));
}

export async function getSettings(uid: string): Promise<AppSettings> {
  const ref = doc(userCol(uid, "settings"), "preferences");
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    return { defaultCurrency: "INR" };
  }
  return snap.data() as AppSettings;
}

export async function saveSettings(uid: string, settings: AppSettings): Promise<void> {
  const ref = doc(userCol(uid, "settings"), "preferences");
  await setDoc(ref, settings, { merge: true });
}

export interface NewBillInput {
  merchant: string;
  date: string;
  currency: string;
  notes?: string;
  printedTotal?: number | null;
  items: {
    name: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    categoryId: string;
  }[];
}

/**
 * Saves a bill and its items. The write lands in the phone's offline cache straight away; `synced` is
 * false when the server hasn't confirmed it within a few seconds (no signal). Firestore then uploads
 * it automatically once the phone is back online.
 */
export async function saveBillWithItems(
  uid: string,
  input: NewBillInput
): Promise<{ billId: string; synced: boolean }> {
  const firestore = requireDb();
  const billRef = doc(userCol(uid, "bills"));
  const billId = billRef.id;

  const total = sumAmounts(input.items.map((item) => Number(item.totalPrice || 0)));
  const bill: Bill = {
    id: billId,
    merchant: input.merchant.trim() || "Unknown Merchant",
    date: input.date,
    currency: input.currency || "INR",
    total,
    ...(typeof input.printedTotal === "number" && Number.isFinite(input.printedTotal)
      ? { printedTotal: input.printedTotal }
      : {}),
    itemCount: input.items.length,
    createdAt: new Date().toISOString(),
    ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
  };

  const batch = writeBatch(firestore);
  batch.set(billRef, bill);

  for (const item of input.items) {
    const itemRef = doc(userCol(uid, "items"));
    const billItem: BillItem = {
      id: itemRef.id,
      billId,
      merchant: bill.merchant,
      date: bill.date,
      currency: bill.currency,
      name: item.name.trim(),
      normalizedName: normalizeItemName(item.name),
      quantity: Number(item.quantity) || 1,
      unitPrice: Number(item.unitPrice) || 0,
      totalPrice: Number(item.totalPrice) || 0,
      categoryId: item.categoryId || "other",
    };
    batch.set(itemRef, billItem);
  }

  const commit = batch.commit();
  const timedOut = Symbol("timedOut");
  const outcome = await Promise.race([
    commit.then(() => "synced" as const),
    new Promise<typeof timedOut>((resolve) => setTimeout(() => resolve(timedOut), SYNC_WAIT_MS)),
  ]);
  if (outcome === timedOut) {
    // Still queued on the phone; report a later failure (e.g. permissions) instead of losing it silently.
    commit.catch((err) => console.error("Bill failed to sync:", err));
    return { billId, synced: false };
  }
  return { billId, synced: true };
}

export async function getBills(uid: string): Promise<Bill[]> {
  const q = query(userCol(uid, "bills"), orderBy("date", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as Bill);
}

export async function getBillWithItems(
  uid: string,
  billId: string
): Promise<{ bill: Bill | null; items: BillItem[] }> {
  const billSnap = await getDoc(doc(userCol(uid, "bills"), billId));
  if (!billSnap.exists()) {
    return { bill: null, items: [] };
  }
  const itemsQ = query(userCol(uid, "items"), where("billId", "==", billId));
  const itemsSnap = await getDocs(itemsQ);
  return {
    bill: billSnap.data() as Bill,
    items: itemsSnap.docs.map((d) => d.data() as BillItem),
  };
}

export async function deleteBill(uid: string, billId: string): Promise<void> {
  const firestore = requireDb();
  const itemsQ = query(userCol(uid, "items"), where("billId", "==", billId));
  const itemsSnap = await getDocs(itemsQ);

  const batch = writeBatch(firestore);
  batch.delete(doc(userCol(uid, "bills"), billId));
  for (const d of itemsSnap.docs) {
    batch.delete(d.ref);
  }
  await batch.commit();
}

export async function getAllItems(uid: string): Promise<BillItem[]> {
  const q = query(userCol(uid, "items"), orderBy("date", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as BillItem);
}

export async function exportAllData(uid: string): Promise<ExportPayload> {
  const [bills, items, categories, settings] = await Promise.all([
    getBills(uid),
    getAllItems(uid),
    getCategories(uid),
    getSettings(uid),
  ]);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    bills,
    items,
    categories,
    // Never put the Gemini API key in a backup file.
    settings: { defaultCurrency: settings.defaultCurrency },
  };
}

export async function importAllData(uid: string, payload: ExportPayload): Promise<void> {
  const firestore = requireDb();
  const CHUNK_SIZE = 400;

  const ops: { ref: ReturnType<typeof doc>; data: unknown; merge?: boolean }[] = [];

  for (const cat of payload.categories || []) {
    ops.push({ ref: doc(userCol(uid, "categories"), cat.id), data: cat });
  }
  for (const bill of payload.bills || []) {
    ops.push({ ref: doc(userCol(uid, "bills"), bill.id), data: bill });
  }
  for (const item of payload.items || []) {
    ops.push({ ref: doc(userCol(uid, "items"), item.id), data: item });
  }
  if (payload.settings) {
    ops.push({
      ref: doc(userCol(uid, "settings"), "preferences"),
      // Merge, so restoring a backup (which has no API key) keeps the key saved on this account.
      data: payload.settings,
      merge: true,
    });
  }

  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(firestore);
    for (const op of ops.slice(i, i + CHUNK_SIZE)) {
      if (op.merge) batch.set(op.ref, op.data as object, { merge: true });
      else batch.set(op.ref, op.data as object);
    }
    await batch.commit();
  }
}

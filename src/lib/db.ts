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
  items: {
    name: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    categoryId: string;
  }[];
}

export async function saveBillWithItems(uid: string, input: NewBillInput): Promise<string> {
  const firestore = requireDb();
  const billRef = doc(userCol(uid, "bills"));
  const billId = billRef.id;

  const total = input.items.reduce((sum, item) => sum + Number(item.totalPrice || 0), 0);
  const bill: Bill = {
    id: billId,
    merchant: input.merchant.trim() || "Unknown Merchant",
    date: input.date,
    currency: input.currency || "INR",
    total: Number(total.toFixed(2)),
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

  await batch.commit();
  return billId;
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
    settings,
  };
}

export async function importAllData(uid: string, payload: ExportPayload): Promise<void> {
  const firestore = requireDb();
  const CHUNK_SIZE = 400;

  const ops: { ref: ReturnType<typeof doc>; data: unknown }[] = [];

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
      data: payload.settings,
    });
  }

  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(firestore);
    for (const op of ops.slice(i, i + CHUNK_SIZE)) {
      batch.set(op.ref, op.data);
    }
    await batch.commit();
  }
}

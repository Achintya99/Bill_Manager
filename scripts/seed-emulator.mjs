// Fills the local Firebase emulators with a demo user and ~6 months of sample receipts.
// Usage (emulators running, see CLAUDE.md): node scripts/seed-emulator.mjs
// Only ever talks to 127.0.0.1; it cannot touch the real Firebase project.
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential } from "firebase/auth";
import { connectFirestoreEmulator, doc, getFirestore, writeBatch } from "firebase/firestore";

const PROJECT = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "demo-bill-manager";
const app = initializeApp({ apiKey: "demo-key", projectId: PROJECT, authDomain: `${PROJECT}.firebaseapp.com`, appId: "demo" });
const auth = getAuth(app);
connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
const db = getFirestore(app);
connectFirestoreEmulator(db, "127.0.0.1", 8085);

// The auth emulator accepts an unsigned JSON "ID token" for a fake Google account.
const fakeGoogleToken = JSON.stringify({ sub: "demo-user", email: "demo@example.com", email_verified: true, name: "Demo User" });
const { user } = await signInWithCredential(auth, GoogleAuthProvider.credential(fakeGoogleToken));
const uid = user.uid;

const CATEGORIES = [
  { id: "groceries", name: "Groceries", color: "#0f766e", isDefault: true },
  { id: "dining", name: "Dining & Cafes", color: "#d97706", isDefault: true },
  { id: "utilities", name: "Utilities & Bills", color: "#2563eb", isDefault: true },
  { id: "shopping", name: "Shopping", color: "#db2777", isDefault: true },
  { id: "health", name: "Health & Pharmacy", color: "#059669", isDefault: true },
  { id: "transport", name: "Transport & Fuel", color: "#4f46e5", isDefault: true },
  { id: "entertainment", name: "Entertainment", color: "#9333ea", isDefault: true },
  { id: "other", name: "Other", color: "#64748b", isDefault: true },
];

// Deterministic pseudo-random numbers, so every seed produces the same data.
let state = 42;
const rand = () => ((state = (state * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (list) => list[Math.floor(rand() * list.length)];
const round2 = (n) => Math.round(n * 100) / 100;

const GROCERIES = [
  ["Potatoes", 1.9, "kg"], ["Whole Milk", 0.96], ["Greek Yogurt, 6-pack", 1.45], ["Sliced Mozzarella", 1.8],
  ["Red Pepper Hummus", 1.45], ["Mexican Tortillas", 1.15], ["Cucumber", 1.57, "kg"], ["Bananas", 1.79, "kg"],
  ["Free-range Eggs, 12", 2.6], ["Sourdough Bread", 1.35], ["Olive Oil 1L", 8.95], ["Tomatoes", 2.29, "kg"],
  ["Chicken Breast", 6.9, "kg"], ["Toilet Paper, Double Roll", 2.4], ["Green Tea", 0.75], ["Garlic 250 g", 1.85],
];
const INDIAN = [["Basmati Rice 5 kg", 11.5], ["Ginger Garlic Paste 300 g", 3.99], ["Whole Green Mung 1 kg", 4.9], ["Biryani Masala 100 g", 2.9], ["Ghee 500 g", 7.5]];

const bills = [];
function addBill(merchant, date, items) {
  bills.push({ merchant, date, items: items.map((i) => ({ ...i, totalPrice: round2(i.quantity * i.unitPrice) })) });
}

const today = new Date();
for (let back = 175; back >= 0; back -= 1) {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const weekday = d.getDay();
  // Price creep over time, so item price trends are visible.
  const inflation = 1 + (175 - back) * 0.0006;
  if (weekday === 6 || (weekday === 3 && rand() < 0.5)) {
    const count = 5 + Math.floor(rand() * 7);
    const chosen = [...GROCERIES].sort(() => rand() - 0.5).slice(0, count);
    if (!chosen.some(([n]) => n === "Potatoes") && rand() < 0.6) chosen.push(GROCERIES[0]);
    addBill(pick(["Mercadona", "Mercadona", "Lidl", "Carrefour Express"]), date, chosen.map(([name, price, unit]) => ({
      name, quantity: unit ? round2(0.4 + rand() * 1.2) : (rand() < 0.2 ? 2 : 1), unitPrice: round2(price * inflation), categoryId: "groceries",
    })));
  }
  if (d.getDate() === 3 || d.getDate() === 18) {
    addBill(pick(["Desi Gourmet", "Spice Bazar"]), date, [...INDIAN].sort(() => rand() - 0.5).slice(0, 2 + Math.floor(rand() * 2))
      .map(([name, price]) => ({ name, quantity: 1, unitPrice: price, categoryId: "groceries" })));
  }
  if (rand() < 0.16) {
    addBill(pick(["Café Federal", "La Mallorquina", "Toma Café"]), date, [
      { name: pick(["Flat White", "Cappuccino", "Café con Leche"]), quantity: 1, unitPrice: pick([2.2, 2.8, 3.2]), categoryId: "dining" },
      ...(rand() < 0.5 ? [{ name: pick(["Croissant", "Napolitana", "Toast with Tomato"]), quantity: 1, unitPrice: pick([1.6, 2.4, 3.1]), categoryId: "dining" }] : []),
    ]);
  }
  if (d.getDate() === 1) {
    addBill("Metro de Madrid", date, [{ name: "Monthly Transport Pass", quantity: 1, unitPrice: 54.6, categoryId: "transport" }]);
    addBill("Iberdrola", date, [{ name: "Electricity", quantity: 1, unitPrice: round2(38 + rand() * 25), categoryId: "utilities" }]);
  }
  if (rand() < 0.04) {
    addBill("Farmacia Sol", date, [{ name: pick(["Ibuprofen 400 mg", "Sunscreen SPF 50", "Vitamin D"]), quantity: 1, unitPrice: pick([3.5, 12.9, 8.4]), categoryId: "health" }]);
  }
  if (back === 60) {
    addBill("MediaMarkt", date, [
      { name: "Washing Machine", quantity: 1, unitPrice: 449, categoryId: "shopping" },
      { name: "Delivery & Installation", quantity: 1, unitPrice: 29, categoryId: "shopping" },
      { name: "Black Friday Discount", quantity: 1, unitPrice: -40, categoryId: "shopping" },
    ]);
  }
  if (rand() < 0.05) {
    addBill("Cines Callao", date, [{ name: "Cinema Ticket", quantity: 2, unitPrice: 9.5, categoryId: "entertainment" }]);
  }
}

const normalize = (name) => name.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
const ops = [];
for (const cat of CATEGORIES) ops.push([doc(db, "users", uid, "categories", cat.id), cat]);
ops.push([doc(db, "users", uid, "settings", "preferences"), { defaultCurrency: "EUR" }]);
bills.forEach((b, i) => {
  const billId = `demo-bill-${String(i).padStart(4, "0")}`;
  const total = round2(b.items.reduce((s, it) => s + it.totalPrice, 0));
  ops.push([doc(db, "users", uid, "bills", billId), {
    id: billId, merchant: b.merchant, date: b.date, currency: "EUR", total, printedTotal: total,
    itemCount: b.items.length, createdAt: `${b.date}T12:00:00.000Z`,
  }]);
  b.items.forEach((it, j) => {
    const itemId = `${billId}-item-${j}`;
    ops.push([doc(db, "users", uid, "items", itemId), {
      id: itemId, billId, merchant: b.merchant, date: b.date, currency: "EUR", name: it.name,
      normalizedName: normalize(it.name), quantity: it.quantity, unitPrice: it.unitPrice, totalPrice: it.totalPrice, categoryId: it.categoryId,
    }]);
  });
});
for (let i = 0; i < ops.length; i += 400) {
  const batch = writeBatch(db);
  for (const [ref, data] of ops.slice(i, i + 400)) batch.set(ref, data);
  await batch.commit();
}
console.log(`Seeded ${bills.length} bills (${ops.length} documents) for demo@example.com (uid ${uid}).`);
process.exit(0);

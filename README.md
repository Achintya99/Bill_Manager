# Bill Manager

A mobile-first **Progressive Web App (PWA)** for scanning bills on your phone, extracting line items and dates with **Google Gemini (free tier)**, grouping bought items across receipts, and categorizing your spending—synced to the cloud on **Firebase's Spark Free Plan**.

## Features
- **Phone-First PWA**: Installable on iOS & Android home screens with native camera capture (`capture="environment"`).
- **AI Receipt Scanning**: Uses `gemini-3.5-flash-lite` (free tier) to extract merchant, date, currency, line items, quantities, prices, and categories—with a manual entry fallback.
- **Zero-Cost Cloud Sync**: Uses **Firebase Auth (Google Sign-In)** + **Cloud Firestore (Spark Free Plan)** with offline caching. Photos are discarded after extraction so you never need paid cloud storage.
- **Smart Grouping**: View recurring purchases grouped by **Item** (e.g., every time you bought Milk, total spent, and dates), by **Category**, or by **Date**.
- **Multi-Currency & Custom Categories**: Supports INR (`₹`), USD (`$`), EUR (`€`), GBP (`£`), AED, SGD, and JPY, plus custom categories and JSON backup export/import.

---

## Free Setup Guide (No Credit Card Required)

### 1. Create a Free Firebase Project (Spark Plan)
1. Go to [Firebase Console](https://console.firebase.google.com/) and create a new project.
2. In **Authentication -> Sign-in method**, enable **Google**.
3. In **Firestore Database**, create a database in **Production mode**, then paste the contents of [`firestore.rules`](./firestore.rules) into the **Rules** tab and publish.
4. In **Project Settings -> General -> Your apps**, register a **Web app** (`</>`) and copy the `firebaseConfig` values.

### 2. Get a Free Gemini API Key
1. Go to [Google AI Studio](https://aistudio.google.com/apikey) and create a free API key (no billing required).
2. You can set it as `GEMINI_API_KEY` on your server/Vercel, **or** paste it directly inside the app's **Settings** page.

### 3. Deploy to Vercel (Free, 1-Click Phone Access)
1. Push this repository to GitHub.
2. Import the repo in [Vercel](https://vercel.com/new).
3. Add the environment variables from `.env.example`:
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
   - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`
   - `GEMINI_API_KEY` (optional if entered in Settings). Only signed-in users of your app can use it: `/api/scan` checks the Firebase sign-in token.
4. In Firebase Console -> **Authentication -> Settings -> Authorized domains**, add your deployed `*.vercel.app` domain.
5. Open the Vercel URL on your phone and tap **Add to Home Screen** (iOS Safari: Share -> Add to Home Screen; Android Chrome: Menu -> Install App).

---

## Local Development
```bash
cp .env.example .env.local
# Fill in your Firebase + Gemini keys in .env.local
npm install
npm run dev
```

Run tests:
```bash
npm test
```

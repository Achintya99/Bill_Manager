# Bill Manager

Phone-first PWA: scan a paper receipt, Gemini reads the items (translated to English), you review and save, then browse spending by item, category and date. Live on Vercel; data in Firebase. Product spec: `docs/SPEC.md`.

## Stack
- Next.js 15 (App Router, `src/app/`), React 19, TypeScript. Client pages use Firebase directly.
- Firebase Auth (Google sign-in) + Cloud Firestore with offline cache (`src/lib/firebase.ts`, `src/lib/db.ts`). Data lives under `users/{uid}/...` (`firestore.rules`).
- `src/app/api/scan/route.ts`: the only server code. Verifies the Firebase ID token (`src/lib/server/auth.ts`, Google's public keys via `jose`), calls Gemini (`gemini-3.5-flash-lite`, free tier), and cleans the answer with `sanitizeScanResult` (`src/lib/scan.ts`).
- Receipt photos are compressed in the browser (`src/lib/image.ts`), shown during review, then discarded (never stored).

## Commands
```bash
npm install
npm test          # vitest (src/lib/__tests__)
npm run build     # production build + type check
npm run dev       # needs .env.local (see .env.example)
```

### Local development without touching the real Firebase project
Needs Java 11+ for the Firestore emulator.
```bash
npm run emulators   # auth on 127.0.0.1:9099, Firestore on 127.0.0.1:8085
npm run seed        # demo@example.com with ~6 months of Madrid receipts
```
Then put this in `.env.local` and run `npm run dev`. "Continue with Google" signs in as the demo user:
```
NEXT_PUBLIC_FIREBASE_API_KEY=demo-key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-bill-manager.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-bill-manager
NEXT_PUBLIC_FIREBASE_APP_ID=demo
NEXT_PUBLIC_FIREBASE_EMULATORS=1
```
`/api/scan` rejects emulator sign-ins (their tokens are unsigned), so test the review screen by intercepting `/api/scan` in Playwright. Never set `NEXT_PUBLIC_FIREBASE_EMULATORS` on Vercel.

## Product decisions (from the product owner)
- English only: the UI is in English and every item name is translated to English. The original Spanish text is not stored.
- Saved bills are not editable (delete and re-enter instead).
- Photos are not kept after scanning (free tier, no Storage).
- Never guess a date: an unreadable date stays empty and the user must enter it.

## Conventions
- Keep pure logic in `src/lib/` with tests in `src/lib/__tests__/`; pages stay thin.
- Styling: colours are CSS variables in `src/app/globals.css`, with a dark-mode set under `prefers-color-scheme: dark`. Don't hard-code colours in components; category colours go through `CategoryIcon` (`--cat-color`).
- Shared UI: `CategoryIcon`/`MerchantAvatar`, `MonthBars`/`Donut`/`Sparkline` (`src/components/Charts.tsx`), `ListSkeleton`. Dates shown to people go through `formatFriendlyDate` (`src/lib/insights.ts`).
- Money: sum with `sumAmounts` (exact to the cent). Discount lines are negative and must stay allowed.
- Dates are `YYYY-MM-DD`; use `localToday()` for "today", never `toISOString()` (that is UTC).
- `/api/scan` must keep rejecting requests without a valid Firebase ID token: the server's Gemini key is otherwise open to anyone.
- Never commit `.env*` files or real receipt photos.
- Small commits with clear messages.

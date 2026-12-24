"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { auth, googleProvider, isFirebaseConfigured } from "@/lib/firebase";
import { Receipt, LogIn, Loader2, AlertTriangle } from "lucide-react";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  signIn: async () => {},
  signOut: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const signIn = async () => {
    if (!auth || !googleProvider) return;
    setAuthError(null);
    if (process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === "1") {
      // Local emulators only: sign in as the demo user from scripts/seed-emulator.mjs (no Google popup).
      const fakeToken = JSON.stringify({ sub: "demo-user", email: "demo@example.com", email_verified: true, name: "Demo User" });
      await signInWithCredential(auth, GoogleAuthProvider.credential(fakeToken));
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === "auth/popup-blocked" || code === "auth/cancelled-popup-request") {
        await signInWithRedirect(auth, googleProvider);
      } else {
        setAuthError(err instanceof Error ? err.message : "Failed to sign in.");
      }
    }
  };

  const signOut = async () => {
    if (!auth) return;
    await firebaseSignOut(auth);
  };

  if (!isFirebaseConfigured) {
    return (
      <div className="app-shell" style={{ padding: "28px 18px" }}>
        <div className="card" style={{ marginTop: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
            <AlertTriangle size={22} color="var(--warning)" />
            <h1 className="page-title" style={{ fontSize: "1.15rem" }}>
              Firebase Setup Required
            </h1>
          </div>
          <p style={{ fontSize: "0.92rem", color: "var(--text-muted)", marginBottom: 14 }}>
            Add your free Firebase Spark project credentials to <code>.env.local</code> (or Vercel
            Environment Variables) to enable Google Sign-In and cloud sync:
          </p>
          <pre
            className="mono"
            style={{
              fontSize: "0.75rem",
              background: "var(--surface-muted)",
              padding: 12,
              borderRadius: "var(--radius-sm)",
              overflowX: "auto",
              lineHeight: 1.6,
            }}
          >
{`NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...`}
          </pre>
          <p style={{ fontSize: "0.84rem", color: "var(--text-muted)", marginTop: 14 }}>
            See <code>README.md</code> for the 5-minute free setup walkthrough.
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div
        className="app-shell"
        style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
      >
        <div style={{ textAlign: "center", color: "var(--text-muted)" }}>
          <Loader2 size={28} className="spin" style={{ marginBottom: 8 }} />
          <p style={{ fontSize: "0.9rem" }}>Loading Bill Manager...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div
        className="app-shell"
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "24px 20px",
        }}
      >
        <div className="card" style={{ padding: 24, textAlign: "center" }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 16,
              background: "var(--accent-soft)",
              color: "var(--accent)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 16,
            }}
          >
            <Receipt size={28} />
          </div>
          <h1 className="page-title" style={{ marginBottom: 8 }}>
            Bill Manager
          </h1>
          <p style={{ fontSize: "0.92rem", color: "var(--text-muted)", marginBottom: 22 }}>
            Snap photos of your bills, group bought items across dates, and track your spending by
            category—synced securely across your devices.
          </p>

          {authError && (
            <div className="alert alert-error" style={{ marginBottom: 16, textAlign: "left" }}>
              <span>{authError}</span>
            </div>
          )}

          <button className="btn btn-primary btn-full" onClick={signIn}>
            <LogIn size={18} />
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

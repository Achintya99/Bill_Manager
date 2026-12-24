import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";

/** Google's public keys for Firebase Auth ID tokens. */
const FIREBASE_JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

let remoteKeys: JWTVerifyGetKey | null = null;
function firebaseKeys(): JWTVerifyGetKey {
  remoteKeys ??= createRemoteJWKSet(new URL(FIREBASE_JWKS_URL));
  return remoteKeys;
}

/** Reads the token from an `Authorization: Bearer <token>` header. */
export function bearerToken(header: string | null): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(header?.trim() ?? "");
  return match ? match[1] : null;
}

/**
 * Checks a Firebase Auth ID token (signature, expiry, project) and returns the user's id,
 * or null if the token is missing or invalid. Needs no service account: only Google's public keys.
 */
export async function verifyFirebaseIdToken(
  token: string | null,
  projectId: string | undefined,
  keys: JWTVerifyGetKey = firebaseKeys()
): Promise<string | null> {
  if (!token || !projectId) return null;
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ["RS256"],
    });
    return typeof payload.sub === "string" && payload.sub.length > 0 ? payload.sub : null;
  } catch {
    return null;
  }
}

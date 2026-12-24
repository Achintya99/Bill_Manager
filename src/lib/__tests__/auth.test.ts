import { beforeAll, describe, expect, it } from "vitest";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type JWTVerifyGetKey } from "jose";
import { bearerToken, verifyFirebaseIdToken } from "../server/auth";

const PROJECT = "bill-manager-test";
let keys: JWTVerifyGetKey;
let privateKey: CryptoKey;
let otherPrivateKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256", { extractable: true });
  privateKey = pair.privateKey;
  otherPrivateKey = (await generateKeyPair("RS256")).privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "RS256" };
  keys = createLocalJWKSet({ keys: [jwk] });
});

function token(opts: { project?: string; sub?: string; expiresIn?: string; key?: CryptoKey } = {}) {
  const project = opts.project ?? PROJECT;
  return new SignJWT({})
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setIssuer(`https://securetoken.google.com/${project}`)
    .setAudience(project)
    .setSubject(opts.sub ?? "user-123")
    .setIssuedAt()
    .setExpirationTime(opts.expiresIn ?? "1h")
    .sign(opts.key ?? privateKey);
}

describe("verifyFirebaseIdToken", () => {
  it("accepts a valid token for this project and returns the user id", async () => {
    expect(await verifyFirebaseIdToken(await token(), PROJECT, keys)).toBe("user-123");
  });

  it.each([
    ["another Firebase project", () => token({ project: "someone-else" })],
    ["an expired token", () => token({ expiresIn: "-1m" })],
    ["a token signed by another key", () => token({ key: otherPrivateKey })],
  ])("rejects %s", async (_name, make) => {
    expect(await verifyFirebaseIdToken(await make(), PROJECT, keys)).toBeNull();
  });

  it("rejects a missing token, garbage, or a server without a project id", async () => {
    expect(await verifyFirebaseIdToken(null, PROJECT, keys)).toBeNull();
    expect(await verifyFirebaseIdToken("not-a-jwt", PROJECT, keys)).toBeNull();
    expect(await verifyFirebaseIdToken(await token(), undefined, keys)).toBeNull();
  });
});

describe("bearerToken", () => {
  it("reads the token from an Authorization header", () => {
    expect(bearerToken("Bearer abc.def")).toBe("abc.def");
    expect(bearerToken("bearer abc")).toBe("abc");
    expect(bearerToken("Basic abc")).toBeNull();
    expect(bearerToken(null)).toBeNull();
  });
});

import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

describe("POST /api/scan", () => {
  it("refuses requests without a valid sign-in token, before touching Gemini", async () => {
    process.env.GEMINI_API_KEY = "server-key";
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "bill-manager-test";
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { POST } = await import("../../app/api/scan/route");
    const cases: Record<string, string>[] = [{}, { authorization: "Bearer not-a-real-token" }];
    for (const headers of cases) {
      const req = new NextRequest("http://localhost/api/scan", {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify({ imageBase64: "aGk=" }),
      });
      const res = await POST(req);
      expect(res.status).toBe(401);
      expect((await res.json()).code).toBe("UNAUTHORIZED");
    }
    // Only Google's public signing keys may have been fetched, never Gemini.
    for (const call of fetchSpy.mock.calls) {
      expect(String(call[0])).not.toContain("generativelanguage");
    }
  });
});

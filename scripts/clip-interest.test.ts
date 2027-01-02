import { describe, expect, it, vi } from "vitest";
import { interestHandler } from "../supabase/functions/clip-interest/handler";

const origin = "https://zuraalexandria.com";
const request = (body: unknown, source = origin) => new Request(`${origin}/functions/v1/clip-interest`, {
  method: "POST", headers: { origin: source, "content-type": "application/json" }, body: JSON.stringify(body),
});

describe("private clip interest endpoint", () => {
  it("normalizes consented email and returns generic acceptance", async () => {
    const register = vi.fn().mockResolvedValue(true);
    const response = await interestHandler({ origin, register })(request({ email: " Person@Example.com ", language: "ka", consent: true }));
    expect(response.status).toBe(202);
    expect(register).toHaveBeenCalledWith("person@example.com", "ka", expect.any(Request));
    expect(await response.json()).toEqual({ accepted: true });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
  it("rejects cross-origin, invalid consent and oversized payload before storage", async () => {
    const register = vi.fn();
    const handler = interestHandler({ origin, register });
    expect((await handler(request({}, "https://other.example"))).status).toBe(403);
    expect((await handler(request({ email: "a@example.com", language: "ka", consent: false }))).status).toBe(400);
    expect((await handler(request(null))).status).toBe(400);
    expect((await handler(request({ padding: "x".repeat(2050) }))).status).toBe(413);
    expect(register).not.toHaveBeenCalled();
  });
  it("returns quota and transient errors without exposing database details", async () => {
    const body = { email: "a@example.com", language: "en", consent: true };
    expect((await interestHandler({ origin, register: async () => false })(request(body))).status).toBe(429);
    const response = await interestHandler({ origin, register: async () => { throw new Error("private SQL detail"); } })(request(body));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("SQL");
  });
});

import { interestHandler } from "./handler.ts";

// Deployment is a separate, owner-approved step. No secrets are read by the website.
const origin = Deno.env.get("CLIP_INTEREST_ORIGIN");
const endpoint = Deno.env.get("SUPABASE_URL");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const hashSecret = Deno.env.get("CLIP_INTEREST_HASH_SECRET");
if (!origin || !endpoint || !serviceKey || !hashSecret) throw new Error("Clip interest backend is not configured");
const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(hashSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);

Deno.serve(interestHandler({
  origin,
  register: async (email, language, request) => {
    // Used for a small abuse quota only, never as authentication. No raw address stored.
    const address = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
    const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(address));
    const ipHash = [...new Uint8Array(signature)].map(byte => byte.toString(16).padStart(2, "0")).join("");
    const response = await fetch(`${endpoint}/rest/v1/rpc/register_clip_interest`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": serviceKey, "Authorization": `Bearer ${serviceKey}` },
      body: JSON.stringify({ p_email: email, p_language: language, p_ip_hash: ipHash }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error("Interest storage unavailable");
    return await response.json() === true;
  },
}));

export interface InterestDependencies {
  origin: string;
  register: (email: string, language: "ka" | "en", request: Request) => Promise<boolean>;
}

/** No email is sent here. Addresses enter a private, pending-interest list only. */
export function interestHandler(dependencies: InterestDependencies): (request: Request) => Promise<Response> {
  return async request => {
    const headers = { "Access-Control-Allow-Origin": dependencies.origin, "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin", "Cache-Control": "no-store", "Content-Type": "application/json" };
    const reply = (status: number) => new Response(JSON.stringify({ accepted: status === 202 }), { status, headers });
    if (request.headers.get("origin") !== dependencies.origin) return reply(403);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return reply(405);
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return reply(415);
    // Stream-bound the body: Content-Length alone can be omitted or spoofed.
    const reader = request.body?.getReader();
    if (!reader) return reply(400);
    let bytes = 0;
    const chunks: Uint8Array[] = [];
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.length;
        if (bytes > 2048) { await reader.cancel(); return reply(413); }
        chunks.push(value);
      }
      const data = new Uint8Array(bytes);
      let offset = 0;
      for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length; }
      const body = JSON.parse(new TextDecoder().decode(data)) as Record<string, unknown> | null;
      if (!body || typeof body.email !== "string" || body.consent !== true || !["ka", "en"].includes(String(body.language))) return reply(400);
      const email = body.email.trim().toLowerCase();
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400);
      return reply(await dependencies.register(email, body.language as "ka" | "en", request) ? 202 : 429);
    } catch (error) {
      return reply(error instanceof SyntaxError ? 400 : 503);
    } finally { reader.releaseLock(); }
  };
}

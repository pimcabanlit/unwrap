// Small helpers every gift function shares: JSON answers that are never cached or indexed, error answers
// in the giver's words, a capped JSON body reader, and the same-origin check for writes. Error bodies
// carry a code and a plain message, never the request's contents.

export const PRIVATE_HEADERS = { "cache-control": "no-store", "x-robots-tag": "noindex", "x-content-type-options": "nosniff" } as const;

export function json(status: number, body: unknown, headers: HeadersInit = {}): Response {
  const h = new Headers(headers);
  for (const [k, v] of Object.entries(PRIVATE_HEADERS)) h.set(k, v);
  return Response.json(body, { status, headers: h });
}

export function problem(status: number, code: string, message: string, extra: Record<string, unknown> = {}): Response {
  return json(status, { error: { code, message, ...extra } });
}

export const notFound = (): Response => problem(404, "not_found", "That gift isn't here.");
export const forbidden = (): Response => problem(403, "not_yours", "This browser didn't make that gift.");
export const methodNotAllowed = (): Response => problem(405, "method", "That isn't allowed here.");

/**
 * Writes must come from Unwrap's own pages. A browser always sends Origin on a cross-site POST, PUT or
 * DELETE; when it is present it must be this deploy's own origin. Requests with no Origin (curl, tests)
 * still need the edit cookie for anything but creating a draft.
 */
export function crossSite(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return true;
  const site = req.headers.get("sec-fetch-site");
  return site !== null && site !== "same-origin" && site !== "none";
}

export const crossSiteProblem = (): Response => problem(403, "cross_site", "That has to come from Unwrap's own page.");

/** Read a JSON body of at most `maxBytes`, or say why not. */
export async function readJson(req: Request, maxBytes: number): Promise<{ value: unknown } | { response: Response }> {
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return { response: problem(415, "json_only", "Send the answers as JSON.") };
  }
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > maxBytes) return { response: problem(413, "too_long", "That's more than Tala can read at once.") };
  const text = await req.text();
  if (new TextEncoder().encode(text).length > maxBytes) return { response: problem(413, "too_long", "That's more than Tala can read at once.") };
  try {
    return { value: JSON.parse(text) };
  } catch {
    return { response: problem(400, "bad_json", "Tala couldn't read that.") };
  }
}

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

/** Read a body of base64 text that decodes to at most `maxBytes` bytes. */
export async function readBase64(req: Request, maxBytes: number): Promise<Uint8Array | "too_big" | "bad"> {
  const maxChars = Math.ceil(maxBytes / 3) * 4;
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > maxChars + 2) return "too_big";
  const text = (await req.text()).trim();
  if (text.length > maxChars) return "too_big";
  if (!text || text.length % 4 !== 0 || !BASE64.test(text)) return "bad";
  const bytes = new Uint8Array(Buffer.from(text, "base64"));
  return bytes.length > maxBytes ? "too_big" : bytes;
}

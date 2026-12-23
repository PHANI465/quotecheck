import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * A quote ID carries its own inputs plus a signature. Nothing is stored, so any server
 * that holds the secret can verify a quote, and changing one character breaks it.
 */
export type QuoteInputs =
  | { kind: "payment"; vehicleId: string; price: number; down: number; apr: number; term: number; taxPercent: number | null; fees: number | null; issuedAt: number }
  | { kind: "delivery"; vehicleId: string; price: number; state: string; issuedAt: number };

const sign = (body: string, secret: string) =>
  createHmac("sha256", secret).update(body).digest().subarray(0, 16).toString("base64url");

export function encodeQuote(quote: QuoteInputs, secret: string): string {
  const fields =
    quote.kind === "payment"
      ? ["p", quote.vehicleId, quote.price, quote.down, quote.apr, quote.term, quote.taxPercent, quote.fees, quote.issuedAt]
      : ["d", quote.vehicleId, quote.price, quote.state, quote.issuedAt];
  const body = `Q${Buffer.from(JSON.stringify(fields)).toString("base64url")}`;
  return `${body}.${sign(body, secret)}`;
}

/** Returns null for anything this server did not sign. */
export function decodeQuote(token: string, secret: string): QuoteInputs | null {
  const [body, signature, ...rest] = token.split(".");
  if (!body?.startsWith("Q") || !signature || rest.length > 0) return null;
  const expected = Buffer.from(sign(body, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;

  // The signature matched, so this is a body we wrote ourselves.
  const f = JSON.parse(Buffer.from(body.slice(1), "base64url").toString("utf8"));
  return f[0] === "p"
    ? { kind: "payment", vehicleId: f[1], price: f[2], down: f[3], apr: f[4], term: f[5], taxPercent: f[6], fees: f[7], issuedAt: f[8] }
    : { kind: "delivery", vehicleId: f[1], price: f[2], state: f[3], issuedAt: f[4] };
}

const DEV_SECRET = "local-development-only";

export function quoteSecret(): string {
  const secret = process.env.QUOTE_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Set QUOTE_SECRET. Without it, anyone could sign a quote.");
  }
  return DEV_SECRET;
}

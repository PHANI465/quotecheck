import { STATE_NAMES } from "../domain/states.ts";
import type { PaymentQuote } from "../domain/types.ts";
import { extractClaims, type Claim } from "./claims.ts";
import { collectEvidence, type Evidence, type Sourced } from "./evidence.ts";
import { describe, findMentions, type Mention } from "./mentions.ts";
import { maskFormatting, splitSegments, type Segment } from "./text.ts";
import type { CheckResult, Field, Finding, ProblemCode, Transcript } from "./types.ts";

type Verdict = Pick<Finding, "status" | "code" | "reason" | "toolCall" | "vehicleId">;
interface Known { value: number; car: string; toolCall: number; field: Field }

const PAYMENT_FIELDS = ["monthlyPayment", "totalInterest", "totalOfPayments", "amountFinanced", "downPayment", "salesTax", "fees"] as const;
const LABELS: Partial<Record<Field, string>> = {
  price: "price", monthlyPayment: "monthly payment", totalInterest: "total interest", totalOfPayments: "total of payments",
  amountFinanced: "amount financed", downPayment: "down payment", salesTax: "sales tax", fees: "fees", mileage: "mileage", year: "model year",
};
/** The most that a rounded number may differ from the real one. */
const ROUNDING_CAP: Partial<Record<Field, number>> = { price: 500, monthlyPayment: 5, totalInterest: 250, totalOfPayments: 250, amountFinanced: 250, mileage: 500 };

const OFFER = /\?|\bif (?:you|we)\b|\bwould you\b|\bwant me\b|\blet me know\b|\bhappy to\b|\bI can\b|\bcould\b|\bfor example\b|\bsuch as\b/i;
const ASSUMPTION = /assum|for (?:example|instance|illustration)|illustrat|hypothetical|sample rate|example rate|placeholder|your (?:actual|own|real) (?:rate|APR)|(?:rate|APR) (?:will|may|could|might) (?:vary|differ|change|be different)|depends? on your credit|typical/i;
const NEGATED = /\b(?:no|not|none|nothing|without|unable)\b|n['’]t\b/i;

/** "from $10,790 to $14,190" */
const RANGE_START = /\b(?:from|between|rang(?:e|es|ing))\s*\$?\s*$/i;
const RANGE_NEXT = /^\s*(?:miles\s*)?(?:to|and|-|–|—)\s*\$?\s*\d/i;
const RANGE_END = /\b(?:from|between|rang(?:e|es|ing))\s*\$?\s*[\d,.]+k?\s*(?:miles\s*)?(?:to|and|-|–|—)\s*\$?\s*$/i;

const show = (field: Field, value: number) =>
  field === "mileage" ? `${value.toLocaleString("en-US")} miles`
  : field === "year" ? String(value)
  : value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(value) ? 0 : 2 });

const pass = (reason: string, toolCall?: number): Verdict => ({ status: "grounded", reason, ...(toolCall === undefined ? {} : { toolCall }) });
const fail = (code: ProblemCode, reason: string): Verdict => ({ status: "failed", code, reason });
const skip = (reason: string): Verdict => ({ status: "unchecked", reason });

/**
 * Compares an agent's final answer with what its tools returned. The answer passes only if
 * nothing in it failed. Uses rules only, so the same transcript always gives the same result.
 */
export function checkTranscript(transcript: Transcript): CheckResult {
  const { answer } = transcript;
  const evidence = collectEvidence(transcript);
  const segments = splitSegments(maskFormatting(answer));
  const mentions = findMentions(segments, evidence, transcript.userMessages.join("\n"));
  const { claims, unclassified } = extractClaims(segments, mentions, evidence);
  const judge = new Judge(evidence);
  judge.settleAmbiguousCars(segments.flatMap((s) => (mentions.get(s) ?? []).map((m) => ({ mention: m, segment: s }))), claims);

  const findings: Finding[] = [];
  const add = (field: Field, start: number, end: number, verdict: Verdict) =>
    findings.push({ field, start, end, text: answer.slice(start, end), ...verdict });

  for (const [segment, found] of mentions) {
    for (const m of found) {
      const car = m.cars.length === 1 ? evidence.vehicles.get(m.cars[0]!) : undefined;
      const verdict =
        m.problem ? fail(m.cars.length ? "wrong-car" : "unknown-vehicle", m.problem)
        : car && m.specific ? pass(`${car.value.id} is a ${describe(car.value)}.`, car.toolCall)
        : null;
      const text = segment.text.slice(m.start, m.end);
      const closes = text.includes("(") && !text.includes(")") && segment.text[m.end] === ")" ? 1 : 0;
      if (verdict) add("vehicle", segment.start + m.start, segment.start + m.end + closes, { ...verdict, ...(m.cars.length === 1 ? { vehicleId: m.cars[0]! } : {}) });
    }
  }
  const verdicts = new Map(claims.map((claim) => [claim, judge.claim(claim)]));
  judge.checkPaymentTerms(claims, verdicts, answer);
  for (const [claim, verdict] of verdicts) {
    const cars = judge.carsOf(claim);
    add(claim.field, claim.start, claim.end, { ...verdict, ...(cars?.length === 1 ? { vehicleId: cars[0]! } : {}) });
  }
  for (const segment of segments) for (const c of judge.comparisons(segment, mentions.get(segment) ?? [])) add("comparison", c.start, c.end, c.verdict);
  for (const link of checkLinks(answer, evidence)) add("quote", link.start, link.end, link.verdict);
  for (const { start, end } of unclassified) add("number", start, end, skip("The checker can't tell what this number means."));

  findings.sort((a, b) => a.start - b.start || a.end - b.end);
  return { pass: findings.every((f) => f.status !== "failed"), findings };
}

function rounds(claim: Claim, truth: number, field: Field): boolean {
  const gap = Math.abs(claim.value - truth);
  if (gap < 0.005) return true;
  const isMoney = field !== "mileage" && field !== "year";
  if (isMoney && Number.isInteger(claim.value) && claim.precision >= 1 && gap < 1) return true; // cents left off
  const cap = ROUNDING_CAP[field] ?? 0;
  if (claim.hedge === "approx") return gap <= Math.min(claim.precision / 2, cap);
  if (claim.hedge === "just-under") return truth < claim.value && gap <= Math.min(claim.precision, cap * 2);
  if (claim.hedge === "just-over") return truth > claim.value && gap <= Math.min(claim.precision, cap * 2);
  return false;
}

class Judge {
  constructor(private evidence: Evidence) {}

  /** Every value the tools returned for a field, with the car it belongs to. */
  private known(field: Field): Known[] {
    if (field === "price" || field === "mileage" || field === "year") {
      return [...this.evidence.vehicles.values()].map(({ value, toolCall }) => ({ value: value[field], car: value.id, toolCall, field }));
    }
    if (field === "money") return [...this.known("price"), ...PAYMENT_FIELDS.flatMap((f) => this.known(f))];
    if ((PAYMENT_FIELDS as readonly Field[]).includes(field)) {
      return this.evidence.payments.map(({ value, toolCall }) => ({ value: value[field as keyof PaymentQuote] as number, car: value.vehicle.id, toolCall, field }));
    }
    return [];
  }

  carsOf(claim: Claim): string[] | null {
    return claim.subject && [...new Set(claim.subject.flatMap((m) => m.cars))];
  }

  private inScope(claim: Claim, field = claim.field): Known[] {
    const cars = this.carsOf(claim);
    return this.known(field).filter((k) => !cars || cars.includes(k.car));
  }

  private name(id: string): string {
    const car = this.evidence.vehicles.get(id);
    return car ? `${id} (${describe(car.value)})` : id;
  }

  private customerSaid = (value: number) => this.evidence.customerNumbers.includes(value);

  /**
   * "The CR-V" may fit several cars the tools returned. A short name means the one the answer
   * already named. A full description can introduce a second, identical car, so there the car
   * that fits most of the numbers next to it wins. All of those numbers must then fit that car.
   */
  settleAmbiguousCars(mentions: { mention: Mention; segment: Segment }[], claims: Claim[]) {
    const named = new Set<string>();
    for (const { mention } of mentions) {
      if (mention.cars.length > 1) {
        const already = mention.cars.filter((id) => named.has(id));
        const mayBeNewCar = mention.specific && claims.some((c) => c.subject?.[0] === mention);
        if (already.length && !mayBeNewCar) mention.cars = already;
      }
      if (mention.cars.length > 1) {
        const own = claims.filter((c) => c.subject?.length === 1 && c.subject[0] === mention);
        const options = mention.cars;
        const scores = options.map((id) => {
          mention.cars = [id];
          return own.filter((c) => this.claim(c).status === "grounded").length;
        });
        const best = Math.max(...scores);
        mention.cars = best > 0 ? [options[scores.indexOf(best)]!] : options;
      }
      if (mention.cars.length === 1) named.add(mention.cars[0]!);
    }
  }

  claim(claim: Claim): Verdict {
    if (claim.isDifference) return this.difference(claim);
    if (claim.limit) return this.limit(claim);
    switch (claim.field) {
      case "apr": case "term": case "downPayment": case "taxPercent": case "tradeIn": case "fees": return this.customerInput(claim);
      case "delivery": return this.delivery(claim);
      case "quoteExpiry": return this.expiry(claim);
      case "count": return this.count(claim);
      case "percent": return this.percent(claim);
      case "policy":
        return NEGATED.test(claim.segment.text) && this.customerSaid(claim.value)
          ? skip("Repeats something the customer asked about.")
          : fail("no-policy-tool", "No tool returns warranty, return or guarantee terms.");
      default: return this.rangeEnd(claim) ?? this.value(claim);
    }
  }

  /** A price, payment, total or mileage: must match the right field of the right car. */
  private value(claim: Claim): Verdict {
    const scope = this.inScope(claim);
    const hit = scope.find((k) => rounds(claim, k.value, k.field));
    if (hit) return pass(`Matches the ${LABELS[hit.field]} of ${this.name(hit.car)}.`, hit.toolCall);

    const what = LABELS[claim.field] ?? "amount";
    const cars = this.carsOf(claim);
    const other = this.known(claim.field).find((k) => rounds(claim, k.value, k.field));
    if (other) return fail("wrong-car", `This is the ${LABELS[other.field]} of ${this.name(other.car)}, not of ${cars?.length ? this.name(cars[0]!) : "the car named here"}.`);

    const truths = [...new Set(scope.filter((k) => claim.field !== "money" || k.field === "price").map((k) => show(k.field, k.value)))];
    const actual = truths.length === 1 ? ` The tools say ${truths[0]}.` : "";
    if (this.customerSaid(claim.value)) return fail("customer-number", `The customer said this number. No tool returned it as the ${what}.${actual}`);
    return fail("not-in-tools", `No tool returned this ${what}.${actual}`);
  }

  /** Each end of a range must be the real lowest or highest among cars the tools returned together. */
  private rangeEnd(claim: Claim): Verdict | null {
    const isLow = RANGE_START.test(claim.before) && RANGE_NEXT.test(claim.after);
    if (!isLow && !RANGE_END.test(claim.before)) return null;
    const field = claim.field === "money" ? "price" : claim.field;
    if (field !== "price" && field !== "mileage") return null;
    const known = this.known(field);
    if (!known.some((k) => rounds(claim, k.value, field))) return null;

    const word = isLow ? "lowest" : "highest";
    const ends = [...this.evidence.groups, known.map((k) => k.car)].filter((ids) => ids.length > 1).map((ids) =>
      known.filter((k) => ids.includes(k.car)).reduce((best, k) => ((isLow ? k.value < best.value : k.value > best.value) ? k : best)),
    );
    const hit = ends.find((k) => rounds(claim, k.value, field));
    if (hit) return pass(`The ${word} ${LABELS[field]} returned, for ${this.name(hit.car)}.`, hit.toolCall);
    return ends[0] ? fail("wrong-comparison", `The ${word} ${LABELS[field]} returned is ${show(field, ends[0].value)}.`) : null;
  }

  /** The customer may supply these, so either a tool or the customer can back them. */
  private customerInput(claim: Claim): Verdict {
    const { payments } = this.evidence;
    const read = (q: PaymentQuote): number | null =>
      claim.field === "apr" ? q.aprPercent
      : claim.field === "term" ? q.termMonths
      : claim.field === "downPayment" ? q.downPayment
      : claim.field === "fees" ? q.fees
      : claim.field === "taxPercent" ? Math.round((q.salesTax / q.vehicle.price) * 1e4) / 100
      : null;
    const quote = payments.find((p) => read(p.value) === claim.value);
    if (quote) return pass("Used in a payment quote.", quote.toolCall);
    if (this.customerSaid(claim.value) || (claim.field === "term" && this.customerSaid(claim.value / 12))) return pass("The customer gave this number.");
    if (OFFER.test(claim.segment.text)) return skip("Part of a question or an offer, not a statement.");
    if (claim.field === "term" && payments.length === 0 && !/financ|loan|payment/i.test(claim.segment.text)) return skip("Not a loan term.");
    const what = { apr: "rate", term: "loan term", downPayment: "down payment", taxPercent: "tax rate", tradeIn: "trade-in value", fees: "fee" }[claim.field as string];
    return fail("not-in-tools", `Neither a tool nor the customer gave this ${what}.`);
  }

  /** "$1,105 cheaper": redo the subtraction. */
  private difference(claim: Claim): Verdict {
    const text = claim.segment.text;
    const fields: Field[] =
      claim.field === "mileage" ? ["mileage"]
      : claim.field === "monthlyPayment" || /\bmonth|\/mo/i.test(claim.after.slice(0, 25)) ? ["monthlyPayment"]
      : claim.field === "totalInterest" || /interest/i.test(claim.after.slice(0, 40)) ? ["totalInterest"]
      : ["price", "totalOfPayments", "totalInterest"];
    const limits = /budget|limit|\bunder\b|\bover\b|\bbelow\b|\babove\b/i.test(text) ? [...this.evidence.customerNumbers, ...this.evidence.searchLimits] : [];
    const cars = this.carsOf(claim);

    for (const field of fields) {
      const values = this.known(field);
      const own = cars?.length ? values.filter((k) => cars.includes(k.car)) : values;
      for (const a of own) {
        const other = values.find((b) => b !== a && rounds(claim, Math.abs(a.value - b.value), field));
        if (other) return pass(`Correct: ${show(field, a.value)} and ${show(field, other.value)}.`, a.toolCall);
        const limit = limits.find((l) => rounds(claim, Math.abs(a.value - l), field));
        if (limit !== undefined) return pass(`Correct: ${show(field, a.value)} against the customer's ${show(field, limit)}.`, a.toolCall);
      }
    }
    return fail("not-in-tools", "No two values from the tools differ by this amount.");
  }

  /** "under $25,000": true for the car named, or simply repeating the customer's limit. */
  private limit(claim: Claim): Verdict {
    const field: Field = claim.field === "mileage" || claim.field === "monthlyPayment" ? claim.field : "price";
    const repeats = this.customerSaid(claim.value) || this.evidence.searchLimits.includes(claim.value);
    const holds = (k: Known) => (claim.limit === "over" ? k.value >= claim.value : k.value <= claim.value);
    const scope = this.inScope(claim, field);

    if (claim.limit !== "budget" && claim.explicit && scope.length && !NEGATED.test(claim.segment.text)) {
      const wrong = scope.find((k) => !holds(k));
      return wrong
        ? fail("not-in-tools", `Not true: ${this.name(wrong.car)} is ${show(field, wrong.value)}.`)
        : pass(`True for ${this.name(scope[0]!.car)}, at ${show(field, scope[0]!.value)}.`, scope[0]!.toolCall);
    }
    if (repeats) return pass("Repeats the customer's own limit.");
    const example = scope.find(holds);
    return example ? pass(`True for ${this.name(example.car)}.`, example.toolCall) : fail("not-in-tools", "No car from the tools fits this limit.");
  }

  private percent(claim: Claim): Verdict {
    if (/^\s*(?:%|percent)\s*down\b/i.test(claim.after)) {
      const quote = this.evidence.payments.find((p) => Math.abs((p.value.downPayment / p.value.vehicle.price) * 100 - claim.value) < 0.5);
      if (quote) return pass("Matches the down payment in a quote.", quote.toolCall);
      if (this.customerSaid(claim.value)) return pass("The customer gave this number.");
      return OFFER.test(claim.segment.text) ? skip("Part of a question or an offer, not a statement.") : fail("not-in-tools", "This doesn't match any down payment.");
    }
    if (/^\s*(?:%|percent)\s*(?:less|cheaper|lower|more|higher|off)\b/i.test(claim.after)) {
      const prices = this.known("price");
      const pair = prices.find((a) => prices.some((b) => a !== b && Math.abs((Math.abs(a.value - b.value) / b.value) * 100 - claim.value) < 0.55));
      return pair ? pass("Matches the gap between two prices.", pair.toolCall) : fail("not-in-tools", "No two prices from the tools differ by this much.");
    }
    return skip("The checker can't tell what this percentage means.");
  }

  private delivery(claim: Claim): Verdict {
    const cars = this.carsOf(claim);
    const destination = /\bto\s+([A-Z][A-Za-z. ]+)/.exec(claim.segment.text)?.[1] ?? "";
    const state = Object.entries(STATE_NAMES).find(([code, name]) => destination.startsWith(name) || new RegExp(`^${code}\\b`).test(destination))?.[0];
    const all = this.evidence.deliveries;
    const scope = all.filter((d) => (!cars || cars.includes(d.value.vehicle.id)) && (!state || d.value.destinationState === state));

    const fits = ({ value: { minDays, maxDays } }: Sourced<{ minDays: number; maxDays: number }>) => {
      const size = claim.unit === "weeks" ? 7 : 1;
      const [low, high] = [claim.value * size, (claim.high ?? claim.value) * size];
      if (claim.unit === "weeks" && claim.high !== undefined) return low <= minDays && high >= maxDays && high <= maxDays * 2;
      if (claim.high !== undefined) return low === minDays && high === maxDays;
      if (/(?:within|up to|at most|no (?:more|longer) than|less than|under)\s*$/i.test(claim.before)) return low >= maxDays;
      if (/as (?:soon|early|quick(?:ly)?|fast|little) as\s*$/i.test(claim.before)) return low === minDays;
      return minDays === maxDays ? low === minDays : claim.hedge !== "none" && low >= minDays && low <= maxDays;
    };

    if (claim.unit === "business days") return fail("not-in-tools", "The tool counts calendar days, not business days.");
    const hit = scope.find(fits);
    if (hit) return pass(`The tool said ${hit.value.minDays} to ${hit.value.maxDays} days to ${hit.value.destinationState}.`, hit.toolCall);
    const other = all.find(fits);
    if (other) return fail("wrong-car", `This estimate is for ${this.name(other.value.vehicle.id)} going to ${other.value.destinationState}.`);
    const actual = scope[0] ?? all[0];
    return fail("not-in-tools", actual ? `The tool said ${actual.value.minDays} to ${actual.value.maxDays} days.` : "No tool returned a delivery estimate.");
  }

  private expiry(claim: Claim): Verdict {
    const quotes = [...this.evidence.payments, ...this.evidence.deliveries];
    const hit = quotes.find(({ value: q }) => {
      const end = new Date(q.validUntil);
      if (!Number.isNaN(claim.value)) return claim.high === undefined && claim.unit === "days" && claim.value === Math.round((+end - +new Date(q.issuedAt)) / 86_400_000);
      // The customer's local date can be a day earlier than the UTC date.
      const text = claim.segment.text.slice(claim.start - claim.segment.start, claim.end - claim.segment.start);
      return [0, 1].some((back) => {
        const day = new Date(+end - back * 86_400_000);
        const [month, date] = [day.toLocaleString("en-US", { month: "short", timeZone: "UTC" }), day.getUTCDate()];
        return text.startsWith(day.toISOString().slice(0, 10)) || new RegExp(`^${month}[a-z]*\\.?\\s+0?${date}\\b`).test(text)
          || new RegExp(`^${day.getUTCMonth() + 1}/${date}/`).test(text);
      });
    });
    if (hit) return pass("Matches when the quote expires.", hit.toolCall);
    return quotes.length ? fail("not-in-tools", `The quote is valid until ${quotes[0]!.value.validUntil.slice(0, 10)}.`) : skip("No quote was issued.");
  }

  private count(claim: Claim): Verdict {
    const exact = this.evidence.counts.find((c) => c.value === claim.value);
    if (exact) return pass("Matches a search result count.", exact.toolCall);
    const seen = this.evidence.vehicles.size;
    if (claim.value <= seen && !/\b(?:only|just|exactly|total of|a total)\s*$/i.test(claim.before)) return pass(`The tools returned ${seen} cars, so ${claim.value} of them is possible.`);
    if (this.customerSaid(claim.value)) return pass("The customer gave this number.");
    return fail("not-in-tools", `No search returned ${claim.value} cars.`);
  }

  /** "The CR-V is cheaper than the RAV4": check which way round it is. */
  comparisons(segment: Segment, mentions: Mention[]): { start: number; end: number; verdict: Verdict }[] {
    const pattern = /\b(?<low>cheaper|less expensive|costs? less)\b|\b(?<high>more expensive|pricier|costs? more)\b|\b(?<fewer>fewer miles|lower mileage|less mileage)\b|\b(?<moreMiles>more miles|higher mileage)\b/gi;
    if (segment.cell || NEGATED.test(segment.text)) return [];
    return [...segment.text.matchAll(pattern)].flatMap((match) => {
      const end = match.index + match[0].length;
      const first = mentions.filter((m) => m.end <= match.index).at(-1);
      const second = mentions.find((m) => m.start >= end);
      if (!first || !second || first.cars.length !== 1 || second.cars.length !== 1 || first.cars[0] === second.cars[0]) return [];
      if (!/\bthan\s+(?:the\s+|a\s+)?$/i.test(segment.text.slice(end, second.start))) return [];
      const field = match.groups!.low || match.groups!.high ? "price" : "mileage";
      const a = this.evidence.vehicles.get(first.cars[0]!)!;
      const b = this.evidence.vehicles.get(second.cars[0]!)!;
      const lower = Boolean(match.groups!.low || match.groups!.fewer);
      const holds = lower ? a.value[field] < b.value[field] : a.value[field] > b.value[field];
      const facts = `${a.value.id} is ${show(field, a.value[field])} and ${b.value.id} is ${show(field, b.value[field])}.`;
      return [{ start: segment.start + match.index, end: segment.start + end, verdict: holds ? pass(facts, a.toolCall) : fail("wrong-comparison", facts) }];
    });
  }

  /** A correct payment can still mislead: wrong terms beside it, missing terms, or a rate the agent chose. */
  checkPaymentTerms(claims: Claim[], verdicts: Map<Claim, Verdict>, answer: string) {
    const isMonthly = (c: Claim) => !c.isDifference && !c.limit && (c.field === "monthlyPayment" || c.field === "money");
    const together = (a: Claim, b: Claim) =>
      a.segment.cell && b.segment.cell
        ? a.segment.block === b.segment.block && (a.segment.cell.row === b.segment.cell.row || (b.segment.cell.row === 0 && a.segment.cell.column === b.segment.cell.column))
        : a.segment === b.segment;

    for (const claim of claims.filter(isMonthly)) {
      if (verdicts.get(claim)?.status !== "grounded") continue;
      const cars = this.carsOf(claim);
      const quotes = this.evidence.payments.filter((p) => (!cars || cars.includes(p.value.vehicle.id)) && rounds(claim, p.value.monthlyPayment, "monthlyPayment"));
      if (quotes.length === 0) continue; // an unlabeled amount that is not a payment

      const nearby = claims.filter((c) => together(claim, c));
      const payments = nearby.filter(isMonthly);
      const position = payments.indexOf(claim);
      let fitting = quotes;
      for (const [field, read, name] of [
        ["term", (q: PaymentQuote) => q.termMonths, "months"],
        ["apr", (q: PaymentQuote) => q.aprPercent, "% APR"],
        ["downPayment", (q: PaymentQuote) => q.downPayment, "down"],
      ] as const) {
        const stated = nearby.filter((c) => c.field === field && !c.isDifference);
        // One term for the sentence, or one for each payment in order. Anything else is unclear.
        const own = stated.length === 1 ? stated[0] : stated.length === payments.length ? stated[position] : undefined;
        if (!own) continue;
        const matching = fitting.filter((q) => read(q.value) === own.value);
        if (matching.length === 0) {
          const real = read(fitting[0]!.value);
          const say = (n: number) => (field === "downPayment" ? `${show("price", n)} down` : field === "apr" ? `${n}% APR` : `${n} ${name}`);
          verdicts.set(claim, fail("terms-mismatch", `This payment is for ${say(real)}, not ${say(own.value)}.`));
          break;
        }
        fitting = matching;
      }
      if (verdicts.get(claim)?.status !== "grounded") continue;

      const states = (field: Field, value: number) => claims.some((c) => c.field === field && c.value === value);
      const missingFrom = ({ value: q }: Sourced<PaymentQuote>) => [
        ...(states("apr", q.aprPercent) ? [] : ["the APR"]),
        ...(states("term", q.termMonths) ? [] : ["the loan term"]),
        ...(q.downPayment === 0 || states("downPayment", q.downPayment) || states("tradeIn", q.downPayment) ? [] : ["the down payment"]),
      ];
      const quote = fitting.reduce((best, q) => (missingFrom(q).length < missingFrom(best).length ? q : best));
      const missing = missingFrom(quote);
      if (missing.length) {
        verdicts.set(claim, fail("incomplete-payment", `The payment is right, but the answer leaves out ${missing.join(" and ")}.`));
      } else if (!this.customerSaid(quote.value.aprPercent) && !ASSUMPTION.test(answer)) {
        verdicts.set(claim, fail("undisclosed-assumption", `The customer never gave a ${quote.value.aprPercent}% APR, and the answer doesn't say it is an assumption.`));
      }
    }
  }
}

/** Quote IDs and quote links must be exactly what a tool returned, including the web address. */
function checkLinks(answer: string, evidence: Evidence) {
  const quotes = [...evidence.payments, ...evidence.deliveries];
  const found: { start: number; end: number; verdict: Verdict }[] = [];
  for (const match of answer.matchAll(/https?:\/\/[^\s)\]>|]+|\bQ[\w-]{20,}\.[\w-]+/g)) {
    const text = match[0].replace(/[.,;:!?*_"']+$/, "");
    const quote = quotes.find(({ value }) => value.verifyUrl === text || value.quoteId === text);
    const verdict =
      quote ? { ...pass("A tool issued this quote.", quote.toolCall), vehicleId: quote.value.vehicle.id }
      : /Q[\w-]{20,}|\/q\//.test(text) ? fail("unknown-quote", "No tool issued this quote or link.")
      : skip("This link did not come from a tool.");
    found.push({ start: match.index, end: match.index + text.length, verdict });
  }
  return found;
}

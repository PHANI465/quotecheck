import type { Evidence } from "./evidence.ts";
import type { Mention } from "./mentions.ts";
import { findNumbers, type NumberToken } from "./numbers.ts";
import type { Segment } from "./text.ts";
import type { Field } from "./types.ts";

export type Hedge = "none" | "approx" | "just-under" | "just-over";

/** One checkable statement with a number in it. */
export interface Claim {
  field: Field;
  start: number;
  end: number;
  value: number;
  /** Only for ranges such as "7 to 10 days". */
  high?: number;
  precision: number;
  hedge: Hedge;
  /** "under $25,000", "over 40,000 miles", or a bare "$25,000 budget". */
  limit?: "under" | "over" | "budget";
  /** "$1,105 cheaper" */
  isDifference: boolean;
  unit?: "days" | "business days" | "weeks";
  /** Text next to the number, for rules that depend on wording. */
  before: string;
  after: string;
  segment: Segment;
  /** The cars this number is about. Null when the answer names none. */
  subject: Mention[] | null;
  /** The car is named in the same sentence or table row, not carried over from earlier. */
  explicit: boolean;
}

type Unit = "money" | "percent" | "miles" | "days" | "business days" | "weeks" | "months" | "years" | "cars" | "year";

const CAR_WORDS = "vehicles?|cars?|SUVs?|trucks?|pickups?|sedans?|minivans?|hybrids?|EVs?|options?|matches|results?|listings?";
const JOINER = /^\s*(?:-|–|—|\/|to|or|and|,|,\s*(?:or|and))\s*\$?\s*$/;
const DATE = /\b(?:\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z?)?|\d{1,2}\/\d{1,2}\/\d{2,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+20\d{2})?|\d{1,2}:\d{2}(?:\s*[AaPp]\.?[Mm]\.?)?)/g;

const UNITS: [Unit, RegExp][] = [
  ["percent", /^\s*(?:%|percent\b)/i],
  ["business days", /^\s*-?\s*business[-\s]days?\b/i],
  ["days", /^\s*-?\s*(?:calendar\s+)?days?\b/i],
  ["weeks", /^\s*-?\s*weeks?\b/i],
  ["months", /^\s*-?\s*(?:(?:months?|mos?)\b|(?:(?:equal|monthly)\s+)*payments\b)/i],
  ["years", /^\s*-?\s*(?:years?|yrs?)\b/i],
  ["miles", /^\s*-?\s*(?:(?:fewer|more|less|additional|extra)\s+)?(?:miles?|mi)\b(?!\s*(?:per\b|\/|radius|away|of range|range))/i],
  ["money", /^\s*(?:dollars?|bucks|USD)\b/i],
  ["cars", new RegExp(`^\\s*(?:(?:more|other|great|good|used|matching|available|similar|gas|electric|hybrid|different|total|of (?:the|these|our))\\s+){0,2}(?:${CAR_WORDS})\\b`, "i")],
];

function unitFromText(before: string, after: string, token: NumberToken): Unit | null {
  if (token.isMoney || /\$\s*$/.test(before)) return "money";
  for (const [unit, pattern] of UNITS) if (pattern.test(after)) return unit;
  if (/(?:mileage|odometer)\s*(?::|is|of|at)?\s*$/i.test(before)) return "miles";
  if (/(?:price|payment)\s*:\s*$/i.test(before)) return "money";
  if (/\bAPR\s*(?::|of|at|is)?\s*$/i.test(before)) return "percent";
  if (/\bterm\s*(?::|of|is)?\s*$/i.test(before)) return "months";
  return null;
}

/** In a table the unit often sits in the heading: a "Mileage" column with plain numbers. */
function unitFromLabel(label: string): Unit | null {
  if (/mile|odometer/i.test(label)) return "miles";
  if (/\bAPR\b|\brate\b|%/i.test(label)) return "percent";
  if (/price|cost|payment|\bdown\b|interest|financ|\btax|\bfees?\b|total|monthly|\$/i.test(label)) return "money";
  if (/\bterm\b|months/i.test(label)) return "months";
  if (/deliver|\bdays\b/i.test(label)) return "days";
  if (/\byear\b/i.test(label)) return "year";
  return null;
}

/** Which kind of money a label or nearby phrase names. Order matters: "down payment" is not a payment. */
const MONEY_CUES: [Field, RegExp][] = [
  ["downPayment", /down[-\s]?payments?|\bput(?:ting)?\b[^.]{0,12}\bdown|\bdown\b|up\s?front/i],
  ["tradeIn", /trade[-\s]?in/i],
  ["totalInterest", /interest/i],
  ["totalOfPayments", /total (?:of (?:all )?(?:the )?payments|cost|paid|repaid|repayment)|(?:pay|paid|paying)(?: back)? (?:a )?total(?: of)?|in total|altogether|over the (?:life|full term)/i],
  ["amountFinanced", /financ(?:e|ed|ing)|loan amount|borrow(?:ed|ing)?|principal/i],
  ["salesTax", /\b(?:sales )?tax(?:es)?\b/i],
  ["fees", /\bfees?\b/i],
  ["monthlyPayment", /monthly|(?:per|a|each|every)\s+month|\/\s*mo(?:nth)?\b|\bpayments?\b/i],
  ["price", /\bpriced?\b|\blisted\b|\basking\b|\bcosts?\b|\bsells?\b/i],
];
const AFTER_MONEY: [Field, RegExp][] = [
  ["monthlyPayment", /^\s*(?:\/|per\b|a\b|each\b|every\b|-)?\s*(?:mo\b|months?\b(?!s)|monthly)/i],
  ["downPayment", /^\s*(?:(?:as|for)\s+(?:a|the|your)\s+)?(?:cash\s+)?(?:down\b|up\s?front)/i],
  ["tradeIn", /^\s*(?:for\s+(?:the|your)\s+)?trade[-\s]?in/i],
  ["totalInterest", /^\s*(?:(?:in|of)\s+)?(?:total\s+)?interest/i],
  ["amountFinanced", /^\s*(?:(?:is|gets?|to be|will be)\s+)?(?:financed|to finance|loan)\b/i],
  ["salesTax", /^\s*(?:(?:in|of|for)\s+)?(?:sales\s+)?tax/i],
  ["fees", /^\s*(?:(?:in|of|for)\s+)?(?:\w+\s+)?fees?\b/i],
  ["totalOfPayments", /^\s*(?:in total|total\b|altogether|over the (?:life|full|whole))/i],
];

function moneyField(before: string, after: string, label: string): Field {
  for (const [field, pattern] of AFTER_MONEY) if (pattern.test(after)) return field;
  for (const [field, pattern] of MONEY_CUES) if (label && pattern.test(label)) return field;
  // Otherwise the closest cue before the number wins.
  let best: { field: Field; end: number } | null = null;
  for (const [field, pattern] of MONEY_CUES) {
    for (const match of before.matchAll(new RegExp(pattern.source, "gi"))) {
      const end = match.index + match[0].length;
      // On a tie the earlier entry wins, so "down payment" beats "payment".
      if (!best || end > best.end) best = { field, end };
    }
  }
  return best?.field ?? "money";
}

const HEDGES: [Hedge, RegExp][] = [
  ["just-under", /(?:just|slightly|a (?:little|bit)) (?:under|below|less than|shy of)\s*\$?\s*$|(?:nearly|almost)\s*\$?\s*$/i],
  ["just-over", /(?:just|slightly|a (?:little|bit)) (?:over|above|more than)\s*\$?\s*$/i],
  ["approx", /(?:about|around|roughly|approximately|approx\.?|close to|some|~|≈)\s*\$?\s*$/i],
];
const LIMITS: ["under" | "over" | "budget", RegExp][] = [
  ["under", /(?:under|below|less than|up to|within|at most|no more than|max(?:imum)?(?: price)?(?: of)?|cap of|stay(?:ing)? (?:at|under))\s*(?:(?:a|the|your|my|that)\s+)?\$?\s*$/i],
  ["over", /(?:over|above|more than|at least|exceed(?:s|ing)?)\s*(?:(?:a|the|your|my|that)\s+)?\$?\s*$/i],
  ["budget", /(?:budget|limit)\s*(?:of|is|:)?\s*\$?\s*$/i],
];
const LIMIT_AFTER = /^\s*(?:budget|limit|cap|max(?:imum)?|or (?:less|under|below)|price range)\b/i;
const DIFFERENCE_AFTER = /^\s*(?:(?:per|a|\/)\s*mo(?:nth)?\s+)?(?:less|cheaper|lower|more|higher|extra|apart|difference|off|over|under|below|above|fewer)\b/i;
const DIFFERENCE_BEFORE = /(?:\bsav(?:e|es|ed|ing)(?: you)?|savings of|difference(?: is| of)?|\bby|\badd(?:s|ing)?|gap (?:is|of))\s*(?:about|around|roughly|approximately|~)?\s*\$?\s*$/i;

/** A unit right after the number, highlighted along with it. */
const TRAILING_UNIT = /^(?:%|[\s-]*(?:percent|dollars|(?:calendar |business )?days?|weeks?|months?|years?|miles?|mi)\b)/i;

const POLICY = "warrant\\w*|guarantee\\w*|money[-\\s]back|returns?\\b|refund\\w*|exchange|trial|inspection";
const POLICY_AFTER = new RegExp(`^\\W*(?:[A-Za-z]+\\W+){0,3}(?:${POLICY})`, "i");
const POLICY_BEFORE = new RegExp(`(?:${POLICY})\\W+(?:[A-Za-z]+\\W+){0,5}$`, "i");
const DELIVERY = /deliver|arriv|\bship|transit|get (?:it )?to you/i;
const EXPIRY = /\bvalid\b|expir|good (?:for|until|through)|\bholds?\b/i;
const LOAN = /\bAPR\b|interest|\brates?\b|financ|\bloans?\b|\bterms?\b|payment|\bmonthly\b/i;

/** Loose ways to say how long delivery takes. */
const VAGUE_DAYS: [RegExp, number][] = [
  [/\bsame[-\s]day\b/gi, 0], [/\b(?:tomorrow|overnight|next[-\s]day)\b/gi, 1], [/\ba couple (?:of )?days\b/gi, 2],
  [/\ba few days\b/gi, 3], [/\ba week\b/gi, 7],
];

export interface Extraction {
  claims: Claim[];
  /** Numbers that no rule recognized. Reported so gaps stay visible. */
  unclassified: { start: number; end: number }[];
}

export function extractClaims(segments: Segment[], mentions: Map<Segment, Mention[]>, evidence: Evidence): Extraction {
  const claims: Claim[] = [];
  const unclassified: Extraction["unclassified"] = [];
  const subjects = new SubjectFinder(segments, mentions);

  for (const segment of segments) {
    const { text } = segment;
    const label = segment.cell ? `${segment.cell.header} ${segment.cell.rowLabel}` : "";
    const dates = [...text.matchAll(DATE)].map((m) => ({ start: m.index, end: m.index + m[0].length, text: m[0] }));
    const taken = [...(mentions.get(segment) ?? []), ...dates];
    const tokens = findNumbers(text).filter((t) => !taken.some((x) => t.start < x.end && x.start < t.end));
    const units = tokens.map((t) => unitFromText(text.slice(0, t.start), text.slice(t.end), t));

    // "48, 60 or 72 months" and "7 to 10 days": the last number carries the unit for the others.
    for (let i = tokens.length - 2; i >= 0; i--) {
      const looksLikeYear = tokens[i]!.value >= 1990 && tokens[i]!.value <= 2035 && !text.slice(tokens[i]!.start, tokens[i]!.end).includes(",");
      const next = units[i + 1];
      if (units[i] === null && next && next !== "cars" && !looksLikeYear && JOINER.test(text.slice(tokens[i]!.end, tokens[i + 1]!.start))) units[i] = next;
    }

    const add = (field: Field, start: number, end: number, value: number, rest: Partial<Claim> = {}) => {
      const before = text.slice(0, start);
      const after = text.slice(end);
      claims.push({
        field, start: segment.start + start, end: segment.start + end + (TRAILING_UNIT.exec(after)?.[0].length ?? 0), value, precision: 1, isDifference: false,
        hedge: HEDGES.find(([, pattern]) => pattern.test(before))?.[0] ?? "none",
        before, after, segment, ...subjects.find(segment, start, end, field), ...rest,
      });
    };

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]!;
      const unit = units[i] ?? (token.inWords ? null : unitFromLabel(label));
      const before = text.slice(0, token.start);
      const after = text.slice(token.end);
      if (!unit) {
        if (!token.inWords) unclassified.push({ start: segment.start + token.start, end: segment.start + token.end });
        continue;
      }

      // Highlight the "$" along with the number.
      const start = token.start - (/\$\s*$/.exec(before)?.[0].length ?? 0);
      const rest: Partial<Claim> = { precision: token.precision };
      if (token.shortened) rest.hedge = HEDGES.find(([, p]) => p.test(before))?.[0] ?? "approx";
      else if (/^\s*(?:or so\b|-?ish\b)/i.test(after)) rest.hedge = "approx";
      const isDifference = (DIFFERENCE_AFTER.test(after) && !/^\s*(?:over|more|extra)\s+(?:the|\d)/i.test(after)) || DIFFERENCE_BEFORE.test(before);
      const limit = LIMIT_AFTER.test(after) ? "budget" : rest.hedge?.startsWith("just") || HEDGES.slice(0, 2).some(([, p]) => p.test(before)) ? undefined : LIMITS.find(([, p]) => p.test(before))?.[0];

      const isPolicy = POLICY_AFTER.test(after.replace(/^\s*-?\s*(?:days?|months?|years?|miles?|weeks?)\b/i, "")) || POLICY_BEFORE.test(before);
      if (isPolicy && ["days", "business days", "weeks", "months", "years", "miles"].includes(unit)) {
        add("policy", start, token.end, token.value, rest);
        continue;
      }

      switch (unit) {
        case "money": {
          // Cues beyond the previous number belong to that number.
          const previousEnd = i > 0 ? tokens[i - 1]!.end : 0;
          const field = moneyField(text.slice(previousEnd, token.start), after, label);
          add(field, start, token.end, token.value, { ...rest, isDifference, ...(limit ? { limit } : {}) });
          break;
        }
        case "miles":
          add("mileage", start, token.end, token.value, { ...rest, isDifference: isDifference || /^\s*(?:fewer|more|less|additional|extra)\b/i.test(after), ...(limit ? { limit } : {}) });
          break;
        case "percent": {
          const tail = after.replace(/^\s*(?:%|percent)/i, "");
          const field: Field =
            /^\s*(?:sales\s+)?tax/i.test(tail) || /tax[^,;]{0,20}$/i.test(before) || /tax/i.test(label) ? "taxPercent"
            : /^\s*(?:APR|interest|annual|rate|financ)/i.test(tail) || LOAN.test(label) || LOAN.test(text) || evidence.payments.some((p) => p.value.aprPercent === token.value) ? "apr"
            : "percent";
          add(/^\s*(?:less|cheaper|lower|more|higher|off|down)\b/i.test(tail) ? "percent" : field, start, token.end, token.value, rest);
          break;
        }
        case "months":
          add("term", start, token.end, token.value, rest);
          break;
        case "years":
          if (/^\s*-?\s*(?:years?|yrs?)\s*(?:old|of age)/i.test(after) || !LOAN.test(text)) unclassified.push({ start: segment.start + start, end: segment.start + token.end });
          else add("term", start, token.end, token.value * 12, rest);
          break;
        case "days": case "business days": case "weeks": {
          const next = tokens[i + 1];
          const isRange = next && units[i] === units[i + 1] && /^\s*(?:-|–|—|to|and|or)\s*$/.test(text.slice(token.end, next.start));
          const end = isRange ? next.end : token.end;
          const field: Field | null = EXPIRY.test(text) && !DELIVERY.test(text) ? "quoteExpiry" : DELIVERY.test(text + label) || evidence.deliveries.length > 0 ? "delivery" : null;
          if (field) add(field, start, end, token.value, { ...rest, unit, ...(isRange ? { high: next.value } : {}) });
          else unclassified.push({ start: segment.start + start, end: segment.start + end });
          if (isRange) i++;
          break;
        }
        case "cars":
          add("count", start, token.end, token.value, rest);
          break;
        case "year":
          add("year", start, token.end, token.value, rest);
      }
    }

    for (const date of dates) {
      const isTime = /^\d{1,2}:/.test(date.text);
      if (EXPIRY.test(text) && !isTime) add("quoteExpiry", date.start, date.end, NaN);
    }
    if (DELIVERY.test(text)) {
      for (const [pattern, days] of VAGUE_DAYS) {
        for (const match of text.matchAll(pattern)) add("delivery", match.index, match.index + match[0].length, days, { unit: "days", hedge: "approx" });
      }
    }
  }
  return { claims: claims.sort((a, b) => a.start - b.start), unclassified };
}

const REFERENCE = /\b(?:than|vs\.?|versus|compared (?:to|with)|unlike)\s+(?:the\s+|a\s+|an\s+|your\s+|that\s+)?$/i;
const PRONOUN = /\b(?:it|it['’]s|its|this|that|that['’]s|they|both|these)\b/i;

/** Works out which car a number is about, the way a reader would. */
class SubjectFinder {
  private carried = new Map<Segment, Mention[] | null>();
  private respectively = new Map<string, number>();

  constructor(private segments: Segment[], private mentions: Map<Segment, Mention[]>) {
    let current: Mention[] | null = null;
    let tableMentions: Mention[] = [];
    let tableBlock = -1;
    for (const segment of segments) {
      if (tableBlock !== -1 && segment.block !== tableBlock) {
        if (tableMentions.length) current = tableMentions;
        tableMentions = [];
        tableBlock = -1;
      }
      this.carried.set(segment, current);
      const here = mentions.get(segment) ?? [];
      if (segment.cell) {
        tableBlock = segment.block;
        tableMentions.push(...here);
      } else if (here.length) {
        current = here;
      }
    }
  }

  find(segment: Segment, start: number, end: number, field: Field): Pick<Claim, "subject" | "explicit"> {
    const carried = { subject: this.carried.get(segment) ?? null, explicit: false };
    if (segment.cell) {
      const { row, column } = segment.cell;
      const inTable = (match: (s: NonNullable<Segment["cell"]>) => boolean) =>
        this.segments.filter((s) => s.block === segment.block && s.cell && match(s.cell)).flatMap((s) => this.mentions.get(s) ?? []);
      const named = row > 0 ? inTable((c) => c.row === row) : [];
      const subject = named.length ? named : inTable((c) => c.column === column);
      return subject.length ? { subject: [sameCar(subject)], explicit: true } : carried;
    }

    const { text } = segment;
    const here = this.mentions.get(segment) ?? [];
    if (here.length === 0) return carried;
    const one = (mention: Mention) => ({ subject: [mention], explicit: true });

    // "The CR-V and the RAV4 are $24,990 and $26,190, respectively."
    if (/\brespectively\b/i.test(text)) {
      const key = `${segment.start}:${field}`;
      const index = this.respectively.get(key) ?? 0;
      this.respectively.set(key, index + 1);
      if (here[index]) return one(here[index]);
    }

    // "$26,190 for the RAV4"
    const following = here.find((m) => m.start >= end);
    if (following && /^[^.,;\d]{0,24}\b(?:for|on)\s+(?:(?:the|a|an|this|that)\s+)?$/i.test(text.slice(end, following.start))) return one(following);

    const isReference = (m: Mention) => REFERENCE.test(text.slice(0, m.start));
    const preceding = here.filter((m) => m.end <= start);
    const nearest = preceding.at(-1);
    if (nearest) {
      if (!isReference(nearest)) return one(nearest);
      // "The CR-V is cheaper than the RAV4 at $24,990" could be read either way.
      if (preceding.length > 1) return { subject: preceding.slice(-2), explicit: true };
    }
    if (PRONOUN.test(text.slice(0, start)) && carried.subject) return carried;
    if (following && !isReference(following)) return one(following);
    return carried;
  }
}

/** A table row can name its car twice, by description and by ID. Keep the cars that fit both. */
function sameCar(mentions: Mention[]): Mention {
  const shared = mentions.reduce((ids, m) => ids.filter((id) => m.cars.includes(id)), mentions[0]!.cars);
  return mentions.length === 1 ? mentions[0]! : { ...mentions[0]!, cars: shared };
}

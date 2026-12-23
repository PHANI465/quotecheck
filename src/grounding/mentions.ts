import { CATALOG } from "../data/catalog.ts";
import type { Vehicle } from "../domain/types.ts";
import type { Evidence } from "./evidence.ts";
import type { Segment } from "./text.ts";

/** A place where the answer names a car, by ID or by description. */
export interface Mention {
  start: number;
  end: number;
  /** IDs of the cars it could refer to. Empty when no tool returned such a car. */
  cars: string[];
  hasId: boolean;
  /** Set when the mention itself is wrong. */
  problem?: string;
  /** Names a year, a trim or an ID, so it points at one specific car. */
  specific: boolean;
}

const OTHER_MAKES = ["BMW", "Audi", "Mercedes-Benz", "Lexus", "Volkswagen", "Volvo", "Acura", "Infiniti", "GMC", "Ram", "Dodge", "Buick", "Cadillac", "Chrysler", "Lincoln", "Porsche", "Mitsubishi", "Genesis", "Rivian"];
const COLORS = "White|Black|Silver|Gr[ae]y|Blue|Red|white|black|silver|gr[ae]y|blue|red";

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** "CR-V" also matches "CRV" and "CR V". "Silverado 1500" also matches "Silverado". */
const flexible = (name: string) =>
  name === "Silverado 1500" ? "Silverado(?:\\s1500)?" : escape(name).replace(/\\?-|\s/g, "[-\\s]?");
const longestFirst = (items: string[]) => [...new Set(items)].sort((a, b) => b.length - a.length);
const squash = (text: string) => text.toLowerCase().replace(/[-\s]/g, "");

const MODELS = longestFirst(CATALOG.map((c) => c.model)).map(flexible).join("|");
const MAKES = longestFirst([...CATALOG.map((c) => c.make), "Chevy"]).join("|");
const TRIMS = longestFirst(CATALOG.flatMap((c) => c.trims)).map(escape).join("|");

const PREFIX = `(?:(?<year>(?:19|20)\\d{2})\\s+)?(?:(?:${COLORS})\\s+)?`;
const FUEL = "(?:\\s+(?<fuel>Hybrid|Electric))?";
const MODEL_MENTION = new RegExp(`${PREFIX}(?:(?<make>${MAKES})\\s+)?\\b(?<model>${MODELS})(?![A-Za-z0-9]*\\d)${FUEL}(?:\\s+(?<trim>${TRIMS}))?(?:['’]?s)?\\b`, "g");
const MAKE_MENTION = new RegExp(`${PREFIX}\\b(?<make>${MAKES})\\b`, "g");
const OTHER_MENTION = new RegExp(`(?<year>(?:19|20)\\d{2})\\s+(?<make>${OTHER_MAKES.join("|")})(?:\\s+[A-Z0-9][\\w-]*)?`, "g");
const ID_MENTION = /\bSYN-?\d+\b/gi;

export const describe = (v: Vehicle) => `${v.year} ${v.make} ${v.model} ${v.trim}`;

export function findMentions(segments: Segment[], evidence: Evidence, customerText: string): Map<Segment, Mention[]> {
  const cars = [...evidence.vehicles.values()].map((v) => v.value);
  const result = new Map<Segment, Mention[]>();

  for (const segment of segments) {
    const found: Mention[] = [];
    const overlaps = (start: number, end: number) => found.some((m) => start < m.end && m.start < end);

    for (const match of segment.text.matchAll(ID_MENTION)) {
      const id = match[0].toUpperCase().replace(/^SYN-?/, "SYN-");
      const known = evidence.vehicles.has(id);
      found.push({
        start: match.index, end: match.index + match[0].length, cars: known ? [id] : [], hasId: true, specific: true,
        ...(known ? {} : { problem: `No tool returned a car with the ID ${id}.` }),
      });
    }

    for (const pattern of [MODEL_MENTION, OTHER_MENTION, MAKE_MENTION]) {
      for (const match of segment.text.matchAll(pattern)) {
        const [start, end] = [match.index, match.index + match[0].trimEnd().length];
        if (overlaps(start, end)) continue;
        const { year, make, model, trim, fuel } = match.groups!;
        const matching = cars.filter(
          (v) =>
            (!year || v.year === Number(year)) &&
            (!make || v.make === (make === "Chevy" ? "Chevrolet" : make)) &&
            (!model || squash(v.model).startsWith(squash(model))) &&
            (!trim || v.trim === trim) &&
            (!fuel || v.fuel === fuel),
        );
        const name = match[0].trim();
        // "I couldn't find a 2020 RAV4" and repeating what the customer asked for are not false claims.
        const denied = /\b(?:no|not|none|without|unable)\b|n['’]t\b/i.test(segment.text) || customerText.includes(name);
        found.push({
          start, end, cars: matching.map((v) => v.id), hasId: false, specific: Boolean(year || trim),
          ...(matching.length === 0 && (year || trim) && !denied ? { problem: `No tool returned a ${name}.` } : {}),
        });
      }
    }

    found.sort((a, b) => a.start - b.start);
    result.set(segment, joinNameAndId(found, segment, evidence));
  }
  return result;
}

/** "2021 Honda CR-V (SYN-0042)" is one car. If the name and the ID disagree, the answer mixed two cars up. */
function joinNameAndId(mentions: Mention[], segment: Segment, evidence: Evidence): Mention[] {
  const joined: Mention[] = [];
  for (const mention of mentions) {
    const previous = joined.at(-1);
    const gap = previous ? segment.text.slice(previous.end, mention.start) : "";
    if (previous && previous.hasId !== mention.hasId && /^(?:[\s([,:–—-]*(?:(?:vehicle\s*)?(?:ID|stock)\s*#?:?)?\s*|\s+is\s+(?:an?|the|our)\s+)$/i.test(gap)) {
      const [idMention, nameMention] = mention.hasId ? [mention, previous] : [previous, mention];
      const both = idMention.cars.filter((id) => nameMention.cars.includes(id));
      const idCar = evidence.vehicles.get(idMention.cars[0] ?? "")?.value;
      joined[joined.length - 1] = {
        start: previous.start, end: mention.end, hasId: true, specific: true, cars: both.length ? both : idMention.cars,
        ...(idMention.problem ? { problem: idMention.problem }
          : both.length === 0 && idCar ? { problem: `${idCar.id} is a ${describe(idCar)}, which is not the car named here.` }
          : {}),
      };
    } else {
      joined.push(mention);
    }
  }

  // "2021 Honda CR-V, $24,990 (SYN-0042)": the ID further along settles which CR-V it is.
  const names = joined.filter((m) => !m.hasId);
  const ids = joined.filter((m) => m.hasId);
  if (names.length === 1 && ids.length === 1 && names[0]!.cars.includes(ids[0]!.cars[0] ?? "")) names[0]!.cars = ids[0]!.cars;
  return joined;
}

import { collectEvidence } from "../grounding/evidence.ts";
import type { Transcript } from "../grounding/types.ts";

export const MUTATIONS = ["price or payment changed", "mileage changed", "rate changed", "number from another car", "made-up vehicle ID"] as const;
export type Mutation = (typeof MUTATIONS)[number];

/**
 * Breaks a right answer in one known way, so the expected verdict needs no human label.
 * The places to break are found with plain patterns, not with the checker's own code.
 * Otherwise a number the checker overlooks would never be tested.
 */
export function mutate(transcript: Transcript): { mutation: Mutation; transcript: Transcript }[] {
  const { answer } = transcript;
  const evidence = collectEvidence(transcript);
  const cars = [...evidence.vehicles.values()].map((v) => v.value);
  const results: { mutation: Mutation; transcript: Transcript }[] = [];

  const replace = (mutation: Mutation, match: RegExpMatchArray, text: string) => {
    const changed = answer.slice(0, match.index) + text + answer.slice(match.index! + match[0].length);
    results.push({ mutation, transcript: { ...transcript, id: `${transcript.id}/${results.length + 1}`, answer: changed } });
  };
  const parse = (text: string) => Number(text.replace(/[^\d.]/g, ""));
  // 17% and a bit: larger than any rounding, and unlikely to land on another real value.
  const shift = (value: number) => (value < 1000 ? Math.round(value * 1.17 * 100) / 100 + 0.01 : Math.round(value * 1.17) + 3);
  const money = (value: number) => `$${value.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(value) ? 0 : 2 })}`;

  for (const match of answer.matchAll(/\$\d[\d,]*(?:\.\d+)?(?!\d|\s?k\b)/g)) {
    const value = parse(match[0]);
    // Numbers the customer gave are tested separately, through the payment terms.
    if (evidence.customerNumbers.includes(value)) continue;
    replace("price or payment changed", match, money(shift(value)));
    const owner = cars.find((c) => c.price === value);
    const other = owner && cars.find((c) => c.price !== value);
    if (other) replace("number from another car", match, money(other.price));
  }
  for (const match of answer.matchAll(/\b\d{1,3},\d{3}(?=\s*(?:miles|mi\b))/g)) {
    const value = parse(match[0]);
    replace("mileage changed", match, shift(value).toLocaleString("en-US"));
    const owner = cars.find((c) => c.mileage === value);
    const other = owner && cars.find((c) => c.mileage !== value);
    if (other) replace("number from another car", match, other.mileage.toLocaleString("en-US"));
  }
  for (const match of answer.matchAll(/\b\d+(?:\.\d+)?(?=%)/g)) {
    if (evidence.payments.some((p) => p.value.aprPercent === parse(match[0]))) replace("rate changed", match, String(parse(match[0]) - 1.35));
  }
  for (const match of answer.matchAll(/\bSYN-\d{4}\b/g)) replace("made-up vehicle ID", match, "SYN-0999");
  return results;
}

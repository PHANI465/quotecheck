import { CATALOG } from "./catalog.ts";
import type { Vehicle } from "../domain/types.ts";

const COLORS = ["White", "Black", "Silver", "Gray", "Blue", "Red"];
const LOTS = ["AZ", "CA", "TX", "FL", "GA", "OH", "IN", "NJ", "PA", "TN"];
const NEWEST_YEAR = 2026;

/** Small seeded random generator (mulberry32), so every run sees the same cars. */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateInventory(count = 400, seed = 42): Vehicle[] {
  const random = seededRandom(seed);
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;

  return Array.from({ length: count }, (_, index) => {
    const entry = pick(CATALOG);
    const age = 1 + Math.floor(random() * 8);
    const mileage = Math.round(age * (7000 + random() * 8000) + random() * 900);
    const trimIndex = Math.floor(random() * entry.trims.length);
    // Made-up depreciation: 11% a year, 3 cents a mile, plus 5% for each trim step.
    const value = entry.newPrice * (1 + trimIndex * 0.05) * 0.89 ** age - mileage * 0.03;
    return {
      id: `SYN-${String(index + 1).padStart(4, "0")}`,
      year: NEWEST_YEAR - age,
      make: entry.make,
      model: entry.model,
      trim: entry.trims[trimIndex]!,
      bodyStyle: entry.body,
      fuel: pick(entry.fuels),
      color: pick(COLORS),
      mileage,
      price: Math.max(6990, Math.round(value / 100) * 100 + 90),
      locatedIn: pick(LOTS),
      synthetic: true,
    };
  });
}

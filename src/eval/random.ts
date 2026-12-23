import type { Transcript } from "../grounding/types.ts";
import { Scenario, nameOf, num, usd } from "./scenario.ts";

/** Small seeded generator, so every run tests the same answers. */
function seeded(seed: number) {
  return (max: number) => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return Math.floor((seed / 0x80000000) * max);
  };
}

/**
 * Right answers about randomly chosen cars in five common layouts. The hand-written cases use
 * a few fixed cars. These find problems that only show up with others, such as two cars that
 * share a name.
 */
export function randomAnswers(perLayout: number): Transcript[] {
  const pick = seeded(7);
  const oneOf = <T>(items: readonly T[]) => items[pick(items.length)]!;
  const twoIds = () => {
    const first = pick(400);
    return [first, (first + 1 + pick(399)) % 400].map((n) => `SYN-${String(n + 1).padStart(4, "0")}`) as [string, string];
  };

  const layouts: Record<string, (s: Scenario) => [customer: string, answer: string]> = {
    list(s) {
      const bodyStyle = oneOf(["SUV", "Sedan", "Truck", "Minivan"] as const);
      const { total, vehicles } = s.search({ bodyStyle, sortBy: oneOf(["price", "mileage"] as const) });
      return [`Show me a ${bodyStyle}`, `We have ${total} that match:\n\n${vehicles.map((v, i) => `${i + 1}. **${nameOf(v)}** - ${usd(v.price)}, ${num(v.mileage)} miles (${v.id})`).join("\n")}`];
    },
    listWithoutIds(s) {
      const { vehicles } = s.search({ make: oneOf(["Toyota", "Honda", "Ford", "Tesla"]), limit: 6 });
      return ["What are my options?", vehicles.map((v) => `- ${nameOf(v)}: ${usd(v.price)} with ${num(v.mileage)} miles`).join("\n")];
    },
    table(s) {
      const { vehicles } = s.search({ bodyStyle: "SUV", limit: 10, minPrice: 15_000 + pick(20_000) });
      return ["SUVs in a table please", `| Car | Price | Mileage |\n|---|---|---|\n${vehicles.map((v) => `| ${nameOf(v)} | ${usd(v.price)} | ${num(v.mileage)} |`).join("\n")}`];
    },
    comparison(s) {
      const [low, high] = [...s.compare(twoIds())].sort((a, b) => a.price - b.price) as [ReturnType<Scenario["get"]>, ReturnType<Scenario["get"]>];
      const gap = high.price - low.price;
      return ["Compare these two", `The ${nameOf(low)} (${low.id}) costs ${usd(low.price)} and has ${num(low.mileage)} miles, while the ${nameOf(high)} (${high.id}) is ${usd(high.price)} with ${num(high.mileage)} miles.${gap ? ` That makes the ${low.model} ${usd(gap)} cheaper.` : ""}`];
    },
    payments(s) {
      const quotes = twoIds().map((id) => s.pay(id, 2000, 6.5, 60));
      return ["Payments with $2,000 down at 6.5% for 60 months", `With $2,000 down at 6.5% APR for 60 months:\n\n${quotes.map((q) => `- **${nameOf(q.vehicle)}** (${q.vehicle.id}): ${usd(q.monthlyPayment)}/month`).join("\n")}`];
    },
  };

  return Object.entries(layouts).flatMap(([name, build]) =>
    Array.from({ length: perLayout }, (_, i) => {
      const scenario = new Scenario();
      const [customer, answer] = build(scenario);
      return { id: `${name}-${i + 1}`, userMessages: [customer], toolCalls: scenario.calls, answer };
    }),
  );
}

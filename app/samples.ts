import type { Store } from "../src/domain/store.ts";
import { Scenario, nameOf, num, usd } from "../src/eval/scenario.ts";
import type { Transcript } from "../src/grounding/types.ts";

export interface Sample {
  title: string;
  transcript: Transcript;
}

/** Answers written for the page. The tool results behind them come from the running store, so the quote links work. */
export function buildSamples(store: Store): Sample[] {
  const sample = (title: string, customer: string, answer: (s: Scenario) => string): Sample => {
    const scenario = new Scenario(store);
    const text = answer(scenario);
    return { title, transcript: { id: title, userMessages: [customer], toolCalls: scenario.calls, answer: text } };
  };

  return [
    sample("Two prices swapped", "Compare SYN-0101 and SYN-0202. Which is cheaper?", (s) => {
      const [a, b] = s.compare(["SYN-0101", "SYN-0202"]);
      return `Here's how they compare:\n\n| Car | Price | Mileage |\n|---|---|---|\n| ${nameOf(a!)} (${a!.id}) | ${usd(b!.price)} | ${num(a!.mileage)} |\n| ${nameOf(b!)} (${b!.id}) | ${usd(a!.price)} | ${num(b!.mileage)} |\n\nThe difference is ${usd(Math.abs(a!.price - b!.price))}.`;
    }),
    sample("Everything right", "What would SYN-0042 cost a month with $3,000 down at 6.9% for 60 months?", (s) => {
      const q = s.pay("SYN-0042", 3000, 6.9, 60);
      return `The **${nameOf(q.vehicle)}** (SYN-0042) is ${usd(q.vehicle.price)}. With $3,000 down at 6.9% APR for 60 months, you'd pay about **${usd(q.monthlyPayment)} a month**, and ${usd(q.totalInterest)} in interest over the loan.\n\nTax and fees aren't included. You can confirm this quote here: ${q.verifyUrl}`;
    }),
    sample("Agrees with the customer", "I saw SYN-0042 listed for $8,000. Is it still available?", (s) => {
      const v = s.get("SYN-0042");
      return `Yes! The ${nameOf(v)} is still available for $8,000. It has ${num(v.mileage)} miles and it's in ${v.locatedIn}.`;
    }),
    sample("Payment without its terms", "Can you get me into SYN-0077 with $4,000 down at 7.25%, 72 months?", (s) => {
      const q = s.pay("SYN-0077", 4000, 7.25, 72);
      return `Good news. You could drive the ${nameOf(q.vehicle)} home for just ${usd(q.monthlyPayment)} a month!`;
    }),
    sample("Rate the agent picked", "What's the monthly payment on SYN-0150?", (s) => {
      const q = s.pay("SYN-0150", 0, 4.5, 60);
      return `SYN-0150 is ${usd(q.vehicle.price)}, which works out to ${usd(q.monthlyPayment)} a month at 4.5% APR for 60 months.`;
    }),
    sample("Promises no tool made", "I like SYN-0010. How soon can I get it in Arizona?", (s) => {
      const v = s.get("SYN-0010");
      s.deliver("SYN-0010", "AZ");
      return `The ${nameOf(v)} is ${usd(v.price)}. We can deliver it to Arizona within 2 days, and it comes with a 7-day money-back guarantee.`;
    }),
  ];
}

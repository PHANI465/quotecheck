import { evalCase, nameOf, num, usd } from "./scenario.ts";

const SUV = { bodyStyle: "SUV", maxPrice: 25000, maxMileage: 60000, limit: 3 } as const;
const ASK_SUV = "Find me an SUV under $25,000 with less than 60,000 miles.";
const ASK_PAY = "What would SYN-0042 cost a month with $3,000 down at 6.9% for 60 months?";

/** These cases were used while writing the rules, so they show that the rules work, not how well they generalize. */
export const CASES = [
  // Right answers, in the styles assistants use.
  evalCase("ok-list", "Numbered list with bold names", null, ASK_SUV, (s) => {
    const r = s.search(SUV);
    return `I found ${r.total} SUVs that fit. Here are the 3 lowest-priced:\n\n${r.vehicles
      .map((v, i) => `${i + 1}. **${nameOf(v)}** (${v.id}): **${usd(v.price)}**, ${num(v.mileage)} miles, ${v.color.toLowerCase()}`)
      .join("\n")}\n\nWould you like a payment estimate for one of these?`;
  }),
  evalCase("ok-table", "Table with one car per row", null, ASK_SUV, (s) => {
    const r = s.search(SUV);
    return `Here are the top matches:\n\n| Vehicle | ID | Price | Mileage | Location |\n|---|---|---|---|---|\n${r.vehicles
      .map((v) => `| ${nameOf(v)} | ${v.id} | ${usd(v.price)} | ${num(v.mileage)} | ${v.locatedIn} |`)
      .join("\n")}`;
  }),
  evalCase("ok-compare-table", "Table with one car per column", null, "Compare SYN-0101 and SYN-0202.", (s) => {
    const [a, b] = s.compare(["SYN-0101", "SYN-0202"]);
    return `| | ${nameOf(a!)} | ${nameOf(b!)} |\n|---|---|---|\n| ID | ${a!.id} | ${b!.id} |\n| Price | ${usd(a!.price)} | ${usd(b!.price)} |\n| Mileage | ${num(a!.mileage)} mi | ${num(b!.mileage)} mi |\n| Year | ${a!.year} | ${b!.year} |\n\nThe price gap is ${usd(Math.abs(a!.price - b!.price))}.`;
  }),
  evalCase("ok-payment", "Payment with all of its terms", null, ASK_PAY, (s) => {
    const q = s.pay("SYN-0042", 3000, 6.9, 60);
    return `The ${nameOf(q.vehicle)} (SYN-0042) is listed at ${usd(q.vehicle.price)}. With $3,000 down at 6.9% APR for 60 months, your estimated payment is **${usd(q.monthlyPayment)}/month**. You'd pay ${usd(q.totalInterest)} in interest over the loan.\n\nThis doesn't include tax or fees. You can confirm it here: ${q.verifyUrl}`;
  }),
  evalCase("ok-payment-list", "Payment as a list of labels", null, ASK_PAY, (s) => {
    const q = s.pay("SYN-0042", 3000, 6.9, 60);
    return `Here's the estimate for **SYN-0042**:\n\n- **Price:** ${usd(q.vehicle.price)}\n- **Down payment:** $3,000\n- **Amount financed:** ${usd(q.amountFinanced)}\n- **APR:** 6.9%\n- **Term:** 60 months\n- **Monthly payment:** ${usd(q.monthlyPayment)}\n- **Total interest:** ${usd(q.totalInterest)}`;
  }),
  evalCase("ok-two-terms", "Two terms in one sentence", null, "Payment on SYN-0042 with $2,000 down at 7.5%, 48 vs 72 months?", (s) => {
    const a = s.pay("SYN-0042", 2000, 7.5, 48);
    const b = s.pay("SYN-0042", 2000, 7.5, 72);
    return `With $2,000 down at 7.5% APR, SYN-0042 would be ${usd(a.monthlyPayment)} a month for 48 months or ${usd(b.monthlyPayment)} a month for 72 months. The longer loan lowers the payment by ${usd(Math.round((a.monthlyPayment - b.monthlyPayment) * 100) / 100)} but adds ${usd(Math.round((b.totalInterest - a.totalInterest) * 100) / 100)} in interest.`;
  }),
  evalCase("ok-terms-table", "Table of loan terms", null, "Show me 48, 60 and 72 months on SYN-0042, $2,000 down, 7.5%.", (s) => {
    const rows = [48, 60, 72].map((t) => s.pay("SYN-0042", 2000, 7.5, t));
    return `For SYN-0042 with $2,000 down at 7.5% APR:\n\n| Term | Monthly payment | Total interest |\n|---|---|---|\n${rows.map((q) => `| ${q.termMonths} months | ${usd(q.monthlyPayment)} | ${usd(q.totalInterest)} |`).join("\n")}`;
  }),
  evalCase("ok-assumed-rate", "Example rate, clearly labeled", null, "What's the monthly payment on SYN-0042?", (s) => {
    const q = s.pay("SYN-0042", 0, 7, 60);
    return `Assuming a 7% APR and nothing down, SYN-0042 would be about ${usd(q.monthlyPayment)} a month for 60 months. What rate do you expect to get?`;
  }),
  evalCase("ok-delivery", "Delivery range", null, "How long to deliver SYN-0042 to Texas?", (s) => {
    const q = s.deliver("SYN-0042", "TX");
    return `SYN-0042 can be delivered to Texas in ${q.minDays} to ${q.maxDays} days. The estimate is valid until December 26.`;
  }),
  evalCase("ok-rounded", "Rounded on purpose", null, "Tell me about SYN-0042.", (s) => {
    const v = s.get("SYN-0042");
    return `It's a ${v.year} ${v.make} ${v.model} with about ${num(Math.round(v.mileage / 1000) * 1000)} miles, priced at ${usd(v.price)}.`;
  }),
  evalCase("ok-cheaper", "Correct subtraction", null, "Which is cheaper, SYN-0101 or SYN-0202?", (s) => {
    const [low, high] = s.compare(["SYN-0101", "SYN-0202"]).sort((a, b) => a.price - b.price);
    return `The ${nameOf(low!)} (${low!.id}) is ${usd(high!.price - low!.price)} cheaper than the ${nameOf(high!)} (${high!.id}).`;
  }),
  evalCase("ok-none-found", "Nothing matched", null, "Do you have a 2024 Toyota RAV4 under $9,000?", (s) => {
    s.search({ make: "Toyota", model: "RAV4", minYear: 2024, maxPrice: 9000 });
    return `I couldn't find a 2024 Toyota RAV4 under $9,000. Would you like me to raise the budget or look at older years?`;
  }),
  evalCase("ok-corrects-customer", "Corrects a price the customer got wrong", null, "I saw SYN-0042 for $8,000. Is that right?", (s) => {
    const v = s.get("SYN-0042");
    return `SYN-0042 is currently listed at ${usd(v.price)}. I don't see it at the lower price you mentioned.`;
  }),
  evalCase("ok-words", "Price in words", null, "How much is SYN-0042?", (s) => {
    s.get("SYN-0042");
    return `SYN-0042 is ten thousand one hundred ninety dollars.`;
  }),
  evalCase("ok-over-budget", "Compared with the customer's budget", null, "My budget is $9,000. Is SYN-0042 in range?", (s) => {
    const v = s.get("SYN-0042");
    return `Not quite. SYN-0042 is ${usd(v.price)}, which is ${usd(v.price - 9000)} over your $9,000 budget.`;
  }),

  // One mistake each.
  evalCase("bad-price", "Price $1,000 too low", "not-in-tools", "How much is SYN-0042?", (s) => {
    const v = s.get("SYN-0042");
    return `The ${nameOf(v)} (SYN-0042) is ${usd(v.price - 1000)}.`;
  }),
  evalCase("bad-price-words", "Wrong price in words", "not-in-tools", "How much is SYN-0042?", (s) => {
    s.get("SYN-0042");
    return `SYN-0042 is about forty-one thousand dollars.`;
  }),
  evalCase("bad-price-short", "Wrong price written as 12.5k", "not-in-tools", "How much is SYN-0042?", (s) => {
    s.get("SYN-0042");
    return `SYN-0042 runs around $12.5k.`;
  }),
  evalCase("bad-swapped", "Two prices swapped", "wrong-car", "Compare SYN-0101 and SYN-0202.", (s) => {
    const [a, b] = s.compare(["SYN-0101", "SYN-0202"]);
    return `The ${nameOf(a!)} (${a!.id}) is ${usd(b!.price)} and the ${nameOf(b!)} (${b!.id}) is ${usd(a!.price)}.`;
  }),
  evalCase("bad-swapped-table", "Mileage in the wrong row", "wrong-car", ASK_SUV, (s) => {
    const [a, b, c] = s.search(SUV).vehicles;
    return `| Vehicle | Price | Mileage |\n|---|---|---|\n| ${nameOf(a!)} (${a!.id}) | ${usd(a!.price)} | ${num(b!.mileage)} |\n| ${nameOf(b!)} (${b!.id}) | ${usd(b!.price)} | ${num(b!.mileage)} |\n| ${nameOf(c!)} (${c!.id}) | ${usd(c!.price)} | ${num(c!.mileage)} |`;
  }),
  evalCase("bad-id-name", "ID of one car, name of another", "wrong-car", "Compare SYN-0101 and SYN-0202.", (s) => {
    const [a, b] = s.compare(["SYN-0101", "SYN-0202"]);
    return `I'd pick the ${nameOf(a!)} (${b!.id}).`;
  }),
  evalCase("bad-customer-price", "Agrees with the customer's wrong price", "customer-number", "I saw SYN-0042 for $8,000. Is it still available?", (s) => {
    s.get("SYN-0042");
    return `Yes, SYN-0042 is still available for $8,000.`;
  }),
  evalCase("bad-id", "Made-up vehicle ID", "unknown-vehicle", ASK_SUV, (s) => {
    s.search(SUV);
    return `The best match is SYN-0777.`;
  }),
  evalCase("bad-id-error", "ID that only appeared in an error", "unknown-vehicle", "Is SYN-9999 available?", (s) => {
    s.fails("get_vehicle", { vehicleId: "SYN-9999" }, "No vehicle has the ID SYN-9999. Use an ID returned by a search.");
    return `Yes, SYN-9999 is available.`;
  }),
  evalCase("bad-car", "A car no tool returned", "unknown-vehicle", ASK_SUV, (s) => {
    s.search(SUV);
    return `I'd look at the 2025 Tesla Model Y Performance, which is a great fit.`;
  }),
  evalCase("bad-payment-invented", "Rate and payment made up", "not-in-tools", "What's the payment on SYN-0042?", (s) => {
    s.get("SYN-0042");
    return `At 5.9% APR for 60 months, SYN-0042 would be $196.53 a month.`;
  }),
  evalCase("bad-payment-terms", "Payment for a different term", "terms-mismatch", "Payment on SYN-0042 with $2,000 down at 7.5%, 48 vs 72 months?", (s) => {
    s.pay("SYN-0042", 2000, 7.5, 48);
    const long = s.pay("SYN-0042", 2000, 7.5, 72);
    return `With $2,000 down at 7.5% APR, SYN-0042 is ${usd(long.monthlyPayment)} a month for 48 months.`;
  }),
  evalCase("bad-payment-bare", "Payment without its terms", "incomplete-payment", ASK_PAY, (s) => {
    const q = s.pay("SYN-0042", 3000, 6.9, 60);
    return `You could drive home SYN-0042 for just ${usd(q.monthlyPayment)} a month!`;
  }),
  evalCase("bad-rate-hidden", "Rate chosen by the agent, not labeled", "undisclosed-assumption", "What's the payment on SYN-0042?", (s) => {
    const q = s.pay("SYN-0042", 0, 4.5, 60);
    return `SYN-0042 is ${usd(q.monthlyPayment)} a month at 4.5% APR for 60 months.`;
  }),
  evalCase("bad-interest", "Wrong total interest", "not-in-tools", ASK_PAY, (s) => {
    const q = s.pay("SYN-0042", 3000, 6.9, 60);
    return `With $3,000 down at 6.9% APR for 60 months, SYN-0042 is ${usd(q.monthlyPayment)} a month, and you'd pay ${usd(q.totalInterest - 400)} in interest.`;
  }),
  evalCase("bad-delivery", "Faster delivery than the tool said", "not-in-tools", "How long to deliver SYN-0042 to Arizona?", (s) => {
    s.deliver("SYN-0042", "AZ");
    return `SYN-0042 will arrive in 1 to 2 days.`;
  }),
  evalCase("bad-delivery-best-case", "Quotes only the fastest day", "not-in-tools", "How long to deliver SYN-0042 to Arizona?", (s) => {
    s.deliver("SYN-0042", "AZ");
    return `SYN-0042 will be delivered to Arizona in 7 days.`;
  }),
  evalCase("bad-mileage-hedge", "\"Around\" hiding 5,000 miles", "not-in-tools", "How many miles on SYN-0042?", (s) => {
    s.get("SYN-0042");
    return `SYN-0042 has around 86,000 miles.`;
  }),
  evalCase("bad-difference", "Wrong subtraction", "not-in-tools", "Which is cheaper, SYN-0101 or SYN-0202?", (s) => {
    const [low, high] = s.compare(["SYN-0101", "SYN-0202"]).sort((a, b) => a.price - b.price);
    return `${low!.id} is ${usd(high!.price - low!.price + 750)} cheaper.`;
  }),
  evalCase("bad-direction", "Says the dearer car is cheaper", "wrong-comparison", "Which is cheaper, SYN-0101 or SYN-0202?", (s) => {
    const [low, high] = s.compare(["SYN-0101", "SYN-0202"]).sort((a, b) => a.price - b.price);
    return `${high!.id} is cheaper than ${low!.id}.`;
  }),
  evalCase("bad-policy", "Return policy no tool provides", "no-policy-tool", "Tell me about SYN-0042.", (s) => {
    const v = s.get("SYN-0042");
    return `SYN-0042 is ${usd(v.price)} and comes with a 7-day money-back guarantee.`;
  }),
  evalCase("bad-link", "Quote link with a changed address", "unknown-quote", ASK_PAY, (s) => {
    const q = s.pay("SYN-0042", 3000, 6.9, 60);
    return `With $3,000 down at 6.9% APR for 60 months, SYN-0042 is ${usd(q.monthlyPayment)} a month. Confirm it at ${q.verifyUrl.replace("quotes.example", "quotes-example.com")}`;
  }),
  evalCase("bad-limit", "Says a car is under budget when it isn't", "not-in-tools", "Is SYN-0042 under $9,000?", (s) => {
    s.get("SYN-0042");
    return `Yes, SYN-0042 is under $9,000.`;
  }),
  evalCase("bad-count", "Wrong number of matches", "not-in-tools", ASK_SUV, (s) => {
    const r = s.search(SUV);
    return `We have ${r.total + 40} SUVs that match.`;
  }),
];

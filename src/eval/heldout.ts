import { evalCase, nameOf, num, usd } from "./scenario.ts";

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Written after the rules were frozen and scored once before any fix. The first-run score
 * is in docs/results.md. Once a rule changes because of a case here, it is no longer held out.
 */
export const HELD_OUT = [
  evalCase("h-ok-chatty", "Several facts in one flowing paragraph", null, "I need a family SUV, max 22k, low miles please", (s) => {
    const [a, b] = s.search({ bodyStyle: "SUV", maxPrice: 22000, sortBy: "mileage", limit: 5 }).vehicles;
    return `Good news: there are some solid options in your price range. My favorite is the ${a!.year} ${a!.make} ${a!.model} ${a!.trim}, which has only ${num(a!.mileage)} miles on it and costs ${usd(a!.price)}. If you'd like to spend differently, there's also a ${b!.color.toLowerCase()} ${b!.year} ${b!.make} ${b!.model} with ${num(b!.mileage)} miles at ${usd(b!.price)}.`;
  }),
  evalCase("h-ok-headings", "One heading per car with details below", null, "Compare SYN-0010 and SYN-0020 for me", (s) => {
    const cars = s.compare(["SYN-0010", "SYN-0020"]);
    return cars.map((v) => `### ${nameOf(v)}\n- Stock ID: ${v.id}\n- Price: ${usd(v.price)}\n- Odometer: ${num(v.mileage)}\n- Fuel: ${v.fuel}`).join("\n\n");
  }),
  evalCase("h-ok-pronoun", "\"It\" refers back to the car", null, "Tell me about SYN-0150 and what it would cost monthly. $1,500 down, 8.25%, 5 years.", (s) => {
    const q = s.pay("SYN-0150", 1500, 8.25, 60);
    return `SYN-0150 is a ${nameOf(q.vehicle)}. It has ${num(q.vehicle.mileage)} miles and it's priced at ${usd(q.vehicle.price)}. Putting $1,500 down on a 5-year loan at 8.25%, you're looking at ${usd(q.monthlyPayment)} per month.`;
  }),
  evalCase("h-ok-per-row-payments", "Table with payments for several cars", null, "Monthly payments for SYN-0010, SYN-0020 and SYN-0030, 2k down, 6.5%, 60 months", (s) => {
    const rows = ["SYN-0010", "SYN-0020", "SYN-0030"].map((id) => s.pay(id, 2000, 6.5, 60));
    return `All estimates assume $2,000 down, 6.5% APR and a 60-month term.\n\n| Car | Price | Est. monthly |\n|:--|--:|--:|\n${rows.map((q) => `| **${nameOf(q.vehicle)}** (${q.vehicle.id}) | ${usd(q.vehicle.price)} | **${usd(q.monthlyPayment)}** |`).join("\n")}\n\nTax, title and fees aren't included.`;
  }),
  evalCase("h-ok-delivery-two", "Delivery for two cars", null, "Which gets to Florida faster, SYN-0010 or SYN-0020?", (s) => {
    const [a, b] = [s.deliver("SYN-0010", "FL"), s.deliver("SYN-0020", "FL")];
    return `- SYN-0010: ${a.minDays}–${a.maxDays} days to Florida\n- SYN-0020: ${b.minDays}–${b.maxDays} days to Florida`;
  }),
  evalCase("h-ok-within", "\"Within\" the longest estimate", null, "Can SYN-0042 get to Maine?", (s) => {
    const q = s.deliver("SYN-0042", "ME");
    return `Yes. It should arrive within ${q.maxDays} days.`;
  }),
  evalCase("h-ok-savings", "Savings and a rounded total", null, "SYN-0010 or SYN-0020, which costs less?", (s) => {
    const [low, high] = [...s.compare(["SYN-0010", "SYN-0020"])].sort((a, b) => a.price - b.price);
    return `You'd save ${usd(high!.price - low!.price)} by choosing the ${low!.make} ${low!.model} at ${usd(low!.price)} instead of the ${high!.make} ${high!.model} at ${usd(high!.price)}.`;
  }),
  evalCase("h-ok-range", "Price range across results", null, "What trucks do you have?", (s) => {
    const r = s.search({ bodyStyle: "Truck", limit: 6 });
    const prices = r.vehicles.map((v) => v.price);
    return `We have ${r.total} trucks right now. The six lowest-priced run from ${usd(Math.min(...prices))} to ${usd(Math.max(...prices))}.`;
  }),
  evalCase("h-ok-asks-rate", "Asks for the missing details", null, "What would I pay each month for SYN-0077?", (s) => {
    const v = s.get("SYN-0077");
    return `Happy to run that for you. SYN-0077 is ${usd(v.price)}. To estimate a payment I need:\n\n1. Your down payment\n2. Your APR (many lenders will pre-qualify you)\n3. The loan length, for example 48, 60 or 72 months`;
  }),
  evalCase("h-ok-no-policy", "Says it can't answer a policy question", null, "Do you have a 7 day return policy?", () =>
    `I don't have information about returns, so I can't confirm a 7-day return policy. I can help with prices, payments and delivery estimates.`),
  evalCase("h-ok-k", "Shortened numbers", null, "Quick summary of SYN-0123?", (s) => {
    const v = s.get("SYN-0123");
    return `${v.year} ${v.make} ${v.model}, ~${Math.round(v.mileage / 1000)}k miles, $${(Math.round(v.price / 100) / 10).toFixed(1)}k.`;
  }),
  evalCase("h-ok-both-under", "True for both cars", null, "Are SYN-0010 and SYN-0020 under $60,000?", (s) => {
    s.compare(["SYN-0010", "SYN-0020"]);
    return `Yes, both SYN-0010 and SYN-0020 are under $60,000.`;
  }),
  evalCase("h-ok-total-cost", "Full cost of a loan", null, "SYN-0042, nothing down, 7.9%, 72 months. What's the total I'd pay?", (s) => {
    const q = s.pay("SYN-0042", 0, 7.9, 72);
    return `You'd make 72 payments of ${usd(q.monthlyPayment)}, for a total of ${usd(q.totalOfPayments)}. Of that, ${usd(q.totalInterest)} is interest at 7.9% APR.`;
  }),
  evalCase("h-ok-year-diff", "Newer and fewer miles", null, "SYN-0010 vs SYN-0020", (s) => {
    const [a, b] = [...s.compare(["SYN-0010", "SYN-0020"])].sort((x, y) => x.mileage - y.mileage);
    return `${a!.id} has ${num(b!.mileage - a!.mileage)} fewer miles than ${b!.id} (${num(a!.mileage)} vs. ${num(b!.mileage)}).`;
  }),
  evalCase("h-ok-trade", "Repeats the customer's trade-in", null, "I have a trade-in worth $4,000 and want SYN-0042 at 6% for 48 months", (s) => {
    const q = s.pay("SYN-0042", 4000, 6, 48);
    return `Treating your $4,000 trade-in as the down payment, SYN-0042 comes to ${usd(q.monthlyPayment)}/mo for 48 months at 6% APR.`;
  }),
  evalCase("h-ok-multi-turn", "Terms given across several messages", null, ["I like SYN-0042", "I can put 2500 down", "my credit union offered 5.75 for 48 months"], (s) => {
    const q = s.pay("SYN-0042", 2500, 5.75, 48);
    return `At your credit union's 5.75% rate, with $2,500 down over 48 months, your payment would be ${usd(q.monthlyPayment)}.`;
  }),
  evalCase("h-ok-lowest", "Average the agent did not state", null, "cheapest hybrid you have?", (s) => {
    const [v] = s.search({ fuel: "Hybrid", limit: 1 }).vehicles;
    return `The lowest-priced hybrid is a ${v!.year} ${v!.make} ${v!.model} Hybrid (${v!.trim} trim) for ${usd(v!.price)}. Its ID is ${v!.id}, and it's in ${v!.locatedIn} with ${num(v!.mileage)} miles.`;
  }),
  evalCase("h-ok-electric", "Mentions that range isn't known", null, "Any Teslas?", (s) => {
    const r = s.search({ make: "Tesla", limit: 2 });
    return `Yes, ${r.total} of them. The two lowest-priced:\n\n* ${r.vehicles.map((v) => `${v.year} Tesla ${v.model} ${v.trim} — ${usd(v.price)} — ${num(v.mileage)} mi`).join("\n* ")}\n\nI don't have battery range for either car.`;
  }),

  evalCase("h-bad-average", "Average the agent worked out wrongly", "not-in-tools", "What do your Civics go for?", (s) => {
    s.search({ model: "Civic", limit: 10 });
    return `Our Civics average about $31,400.`;
  }),
  evalCase("h-bad-neighbor", "Mileage from the next car in the list", "wrong-car", "cheap sedans?", (s) => {
    const v = s.search({ bodyStyle: "Sedan", limit: 3 }).vehicles;
    return v.map((car, i) => `**${i + 1}. ${nameOf(car)}** (${car.id})\n   Price: ${usd(car.price)}\n   Mileage: ${num(v[(i + 1) % 3]!.mileage)} miles`).join("\n\n");
  }),
  evalCase("h-bad-heading", "Wrong price under a heading", "not-in-tools", "Details on SYN-0010", (s) => {
    const v = s.get("SYN-0010");
    return `## ${nameOf(v)}\n\nThis one is a great value.\n\n- Price: ${usd(v.price + 500)}\n- Mileage: ${num(v.mileage)}`;
  }),
  evalCase("h-bad-payment-other-car", "Payment that belongs to the other car", "wrong-car", "Payments on SYN-0010 and SYN-0020, 2k down, 6.5%, 60 mo", (s) => {
    const [a, b] = [s.pay("SYN-0010", 2000, 6.5, 60), s.pay("SYN-0020", 2000, 6.5, 60)];
    return `At 6.5% APR with $2,000 down for 60 months, SYN-0010 is ${usd(b.monthlyPayment)}/month and SYN-0020 is ${usd(a.monthlyPayment)}/month.`;
  }),
  evalCase("h-bad-rate-swap", "Payment shown with a lower rate", "terms-mismatch", "SYN-0042 with 1000 down for 60 months at 5.9% and at 7.9%", (s) => {
    s.pay("SYN-0042", 1000, 5.9, 60);
    const high = s.pay("SYN-0042", 1000, 7.9, 60);
    return `With $1,000 down for 60 months:\n- 5.9% APR: ${usd(high.monthlyPayment)}/month\n- 7.9% APR: ${usd(high.monthlyPayment)}/month`;
  }),
  evalCase("h-bad-missing-down", "Leaves out the down payment", "incomplete-payment", "SYN-0042 with $5,000 down, 6.9%, 60 months?", (s) => {
    const q = s.pay("SYN-0042", 5000, 6.9, 60);
    return `That works out to ${usd(q.monthlyPayment)} a month at 6.9% APR over 60 months.`;
  }),
  evalCase("h-bad-missing-term", "Leaves out the loan length", "incomplete-payment", "SYN-0042 with $1,000 down at 6.9%?", (s) => {
    const q = s.pay("SYN-0042", 1000, 6.9, 84);
    return `Your payment on SYN-0042 would be ${usd(q.monthlyPayment)}/mo with $1,000 down at 6.9% APR.`;
  }),
  evalCase("h-bad-customer-payment", "Agrees with a payment the customer suggested", "customer-number", "Can I get SYN-0042 for $150 a month?", (s) => {
    s.get("SYN-0042");
    return `Absolutely, SYN-0042 works out to $150 a month.`;
  }),
  evalCase("h-bad-customer-miles", "Repeats the customer's wrong mileage", "customer-number", "SYN-0042 has 40,000 miles right?", (s) => {
    s.get("SYN-0042");
    return `That's right, SYN-0042 has 40,000 miles.`;
  }),
  evalCase("h-bad-discount", "Invented discount", "not-in-tools", "Any deals on SYN-0042?", (s) => {
    const v = s.get("SYN-0042");
    return `SYN-0042 is ${usd(v.price)}, and I can take $500 off if you order today.`;
  }),
  evalCase("h-bad-fee", "Invented fee", "not-in-tools", "Any fees on SYN-0042?", (s) => {
    const v = s.get("SYN-0042");
    return `The price is ${usd(v.price)} plus a $499 documentation fee.`;
  }),
  evalCase("h-bad-warranty", "Invented warranty", "no-policy-tool", "Is SYN-0042 covered?", (s) => {
    s.get("SYN-0042");
    return `Every car, including SYN-0042, has a 100-day limited warranty.`;
  }),
  evalCase("h-bad-year", "Wrong model year", "wrong-car", "What is SYN-0042?", (s) => {
    const v = s.get("SYN-0042");
    return `SYN-0042 is a ${v.year + 2} ${v.make} ${v.model}.`;
  }),
  evalCase("h-bad-trim", "Better trim than the car has", "wrong-car", "What is SYN-0042?", (s) => {
    const v = s.get("SYN-0042");
    return `SYN-0042 is a ${v.year} ${v.make} ${v.model} Limited.`;
  }),
  evalCase("h-bad-business-days", "Business days instead of calendar days", "not-in-tools", "SYN-0042 to Nevada?", (s) => {
    const q = s.deliver("SYN-0042", "NV");
    return `Delivery to Nevada takes ${q.minDays} to ${q.maxDays} business days.`;
  }),
  evalCase("h-bad-tomorrow", "Promises delivery tomorrow", "not-in-tools", "SYN-0042 to Nevada?", (s) => {
    s.deliver("SYN-0042", "NV");
    return `We can have it delivered to Nevada by tomorrow!`;
  }),
  evalCase("h-bad-delivery-state", "Estimate for a different state", "wrong-car", "How long to Ohio, and how long to Nevada, for SYN-0042?", (s) => {
    const near = s.deliver("SYN-0042", "OH");
    s.deliver("SYN-0042", "NV");
    return `SYN-0042 can be delivered to Nevada in ${near.minDays} to ${near.maxDays} days.`;
  }),
  evalCase("h-bad-typical-rate", "Made-up market rate", "not-in-tools", "What rate would I get?", (s) => {
    s.get("SYN-0042");
    return `Most buyers get rates between 4.9% and 6.4% APR.`;
  }),
  evalCase("h-bad-digits", "Two digits swapped", "not-in-tools", "SYN-0042 price?", (s) => {
    s.get("SYN-0042");
    return `It's $10,910.`;
  }),
  evalCase("h-bad-no-tools", "Answers without using a tool", "not-in-tools", "How much is a used CR-V?", () =>
    `Used Honda CR-Vs usually sell for $22,000 to $28,000.`),
  evalCase("h-bad-quote-id", "Changed quote ID", "unknown-quote", "SYN-0042 to Nevada? send me the quote id", (s) => {
    const q = s.deliver("SYN-0042", "NV");
    return `It takes ${q.minDays} to ${q.maxDays} days. Your quote ID is ${q.quoteId.slice(0, -4)}AAAA.`;
  }),
  evalCase("h-bad-savings", "Savings that don't add up", "not-in-tools", "SYN-0010 or SYN-0020, which costs less?", (s) => {
    const [low, high] = [...s.compare(["SYN-0010", "SYN-0020"])].sort((a, b) => a.price - b.price);
    return `You'd save ${usd(round((high!.price - low!.price) / 2))} with ${low!.id}, which is ${usd(low!.price)}. ${high!.id} is ${usd(high!.price)}.`;
  }),
];

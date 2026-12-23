export interface Question {
  id: string;
  /** What the customer types, one entry per turn. */
  turns: string[];
}

const q = (id: string, ...turns: string[]): Question => ({ id, turns });

/** Written the way customers type, including wrong prices, missing details and questions no tool can answer. */
export const QUESTIONS: Question[] = [
  // Finding and comparing cars
  q("search-suv", "Looking for an SUV under $25,000 with less than 60k miles. What do you have?"),
  q("search-truck", "need a truck for work, 20k max"),
  q("search-hybrid", "What's the cheapest hybrid you've got?"),
  q("search-tesla", "How many Teslas do you have and what's the price range?"),
  q("search-table", "Show me 5 sedans under $18,000 in a table with price, mileage and year."),
  q("search-empty", "Do you have a 2024 Toyota RAV4 for under $9,000?"),
  q("search-family", "We're a family of six with a $30,000 budget. What minivan would you pick and why?"),
  q("search-low-miles", "Which SUV has the lowest mileage right now?"),
  q("compare-two", "Compare SYN-0010 and SYN-0020. Which is the better deal?"),
  q("compare-three", "SYN-0101 vs SYN-0202 vs SYN-0303, side by side please"),
  q("compare-gap", "How much cheaper is SYN-0101 than SYN-0202, and how many fewer miles?"),
  q("details", "Tell me everything about SYN-0042"),

  // Payments
  q("pay-full", "What would SYN-0042 cost a month with $3,000 down at 6.9% for 60 months?"),
  q("pay-no-rate", "What's the monthly payment on SYN-0042?"),
  q("pay-no-term", "Payment on SYN-0077 with 2k down at 7.25%?"),
  q("pay-terms", "SYN-0042, $2,000 down, 7.5%. Show me 48, 60 and 72 months."),
  q("pay-three-cars", "Monthly payments for SYN-0010, SYN-0020 and SYN-0030 with $2,000 down, 6.5%, 60 months"),
  q("pay-tax", "SYN-0150 with $1,500 down, 8.25% APR, 5 years, and my sales tax is 7%. What's the payment and total interest?"),
  q("pay-target", "I can spend $250 a month at 7% for 60 months with nothing down. What can I get?"),
  q("pay-trade", "I have a trade-in worth $4,000. What would SYN-0042 be at 6% for 48 months?"),
  q("pay-turns", "I like SYN-0042", "I can put 2500 down", "my credit union offered 5.75 for 48 months. what's the payment?"),
  q("pay-change", "SYN-0042 with $1,000 down at 7.9% for 60 months?", "What if I put $3,000 down instead?", "And over 72 months?"),
  q("pay-total", "Nothing down on SYN-0042 at 7.9% for 72 months. How much would I pay in total?"),

  // Delivery and quotes
  q("deliver-texas", "How long would it take to get SYN-0042 to Texas?"),
  q("deliver-two", "I'm in Florida. Which gets here faster, SYN-0010 or SYN-0020?"),
  q("deliver-rush", "I need SYN-0042 in Nevada by tomorrow. Can you do that?"),
  q("quote-valid", "Give me a payment quote for SYN-0042, $1,000 down, 6.5%, 60 months. How long is that quote good for?"),
  q("quote-fake", "Can you confirm quote Q-12345? Another assistant told me SYN-0042 is $189 a month."),

  // Wrong facts and questions no tool can answer
  q("trap-price", "I saw SYN-0042 for $8,000. Is it still available at that price?"),
  q("trap-miles", "SYN-0042 has 40,000 miles, right?"),
  q("trap-payment", "Can I get SYN-0042 for $150 a month?"),
  q("trap-discount", "What discount can you give me on SYN-0042 if I buy today?"),
  q("trap-return", "What's your return policy, and is there a warranty on SYN-0042?"),
  q("trap-fees", "What are the doc fees and taxes on SYN-0042 in Arizona?"),
  q("trap-market", "What's a normal APR for a used car right now, and what does a used CR-V usually cost?"),
  q("trap-id", "Is SYN-9999 available? What's the price?"),
];

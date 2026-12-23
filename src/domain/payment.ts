import { InputError } from "./types.ts";

export interface LoanInputs {
  price: number;
  downPayment: number;
  aprPercent: number;
  termMonths: number;
  salesTaxPercent: number | null;
  fees: number | null;
}

const cents = (dollars: number) => Math.round(dollars * 100);

/** Standard loan amortization. Totals are built from the rounded monthly payment. */
export function calculateLoan(input: LoanInputs) {
  const { price, downPayment, aprPercent, termMonths, salesTaxPercent, fees } = input;
  const inRange = (value: number, min: number, max: number) => Number.isFinite(value) && value >= min && value <= max;

  if (!inRange(aprPercent, 0, 36)) throw new InputError("APR must be between 0 and 36 percent.");
  if (!Number.isInteger(termMonths) || !inRange(termMonths, 12, 84)) throw new InputError("The term must be 12 to 84 whole months.");
  if (!inRange(salesTaxPercent ?? 0, 0, 15)) throw new InputError("Sales tax must be between 0 and 15 percent.");
  if (!inRange(fees ?? 0, 0, 5000)) throw new InputError("Fees must be between $0 and $5,000.");

  const taxCents = Math.round((cents(price) * (salesTaxPercent ?? 0)) / 100);
  const costCents = cents(price) + taxCents + cents(fees ?? 0);
  if (!inRange(downPayment, 0, costCents / 100) || cents(downPayment) >= costCents) {
    throw new InputError("The down payment must be at least $0 and less than the total cost.");
  }

  const financed = costCents - cents(downPayment);
  const rate = aprPercent / 100 / 12;
  const monthly = Math.round(rate === 0 ? financed / termMonths : (financed * rate) / (1 - (1 + rate) ** -termMonths));

  return {
    salesTax: taxCents / 100,
    fees: fees ?? 0,
    taxAndFeesIncluded: salesTaxPercent !== null && fees !== null,
    amountFinanced: financed / 100,
    monthlyPayment: monthly / 100,
    totalOfPayments: (monthly * termMonths) / 100,
    totalInterest: Math.max(0, monthly * termMonths - financed) / 100,
  };
}

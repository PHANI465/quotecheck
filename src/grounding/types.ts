export interface ToolCall {
  name: string;
  input: unknown;
  result: unknown;
  isError: boolean;
}

/** What happened in one conversation, in the form the checker needs. */
export interface Transcript {
  id: string;
  userMessages: string[];
  toolCalls: ToolCall[];
  answer: string;
  meta?: { model?: string; recordedAt?: string; questionId?: string };
}

export type Field =
  | "price" | "monthlyPayment" | "downPayment" | "totalInterest" | "totalOfPayments" | "amountFinanced"
  | "salesTax" | "fees" | "tradeIn" | "money"
  | "mileage" | "year" | "apr" | "taxPercent" | "percent" | "term"
  | "delivery" | "quoteExpiry" | "policy" | "count"
  | "vehicle" | "quote" | "comparison" | "number";

export type ProblemCode =
  | "not-in-tools"
  | "wrong-car"
  | "customer-number"
  | "unknown-vehicle"
  | "unknown-quote"
  | "terms-mismatch"
  | "incomplete-payment"
  | "undisclosed-assumption"
  | "wrong-comparison"
  | "no-policy-tool";

export interface Finding {
  field: Field;
  /** Position in the answer, so a page can highlight it. */
  start: number;
  end: number;
  text: string;
  status: "grounded" | "failed" | "unchecked";
  code?: ProblemCode;
  reason: string;
  /** Which tool call backs a grounded claim. */
  toolCall?: number;
  /** The car the claim is about, when that is clear. */
  vehicleId?: string;
}

export interface CheckResult {
  pass: boolean;
  findings: Finding[];
}

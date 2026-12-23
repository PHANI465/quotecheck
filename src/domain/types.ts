import { z } from "zod";

export const BODY_STYLES = ["SUV", "Sedan", "Truck", "Minivan"] as const;
export const FUELS = ["Gas", "Hybrid", "Electric"] as const;
export type BodyStyle = (typeof BODY_STYLES)[number];
export type Fuel = (typeof FUELS)[number];

/*
 * One schema per tool result. The MCP server validates its output with these, and the
 * grounding checker reads recorded results with the same ones, so a result that does not
 * parse can never count as evidence.
 */
export const VehicleSchema = z.object({
  id: z.string(),
  year: z.number().int(),
  make: z.string(),
  model: z.string(),
  trim: z.string(),
  bodyStyle: z.enum(BODY_STYLES),
  fuel: z.enum(FUELS),
  color: z.string(),
  mileage: z.number().int(),
  price: z.number().describe("Dollars, before tax and fees"),
  locatedIn: z.string().describe("Two-letter state code"),
  synthetic: z.literal(true),
});
export type Vehicle = z.infer<typeof VehicleSchema>;

export const SearchResultSchema = z.object({
  total: z.number().int().describe("How many cars match, including any not listed here"),
  vehicles: z.array(VehicleSchema),
});
export type SearchResult = z.infer<typeof SearchResultSchema>;

export const VehicleListSchema = z.object({ vehicles: z.array(VehicleSchema) });

const quoteFields = {
  quoteId: z.string(),
  verifyUrl: z.string().describe("Give this link to the customer so they can confirm the quote"),
  issuedAt: z.string(),
  validUntil: z.string(),
  vehicle: VehicleSchema,
};

export const PaymentQuoteSchema = z.object({
  ...quoteFields,
  downPayment: z.number(),
  aprPercent: z.number(),
  termMonths: z.number().int(),
  salesTax: z.number(),
  fees: z.number(),
  taxAndFeesIncluded: z.boolean(),
  amountFinanced: z.number(),
  monthlyPayment: z.number(),
  totalInterest: z.number(),
  totalOfPayments: z.number(),
});
export type PaymentQuote = z.infer<typeof PaymentQuoteSchema>;

export const DeliveryQuoteSchema = z.object({
  ...quoteFields,
  destinationState: z.string(),
  minDays: z.number().int().describe("Calendar days"),
  maxDays: z.number().int().describe("Calendar days"),
});
export type DeliveryQuote = z.infer<typeof DeliveryQuoteSchema>;

export const QuoteCheckSchema = z.object({
  status: z.enum(["valid", "expired", "changed", "invalid"]),
  message: z.string(),
  payment: PaymentQuoteSchema.optional(),
  delivery: DeliveryQuoteSchema.optional(),
});
export type QuoteCheck = z.infer<typeof QuoteCheckSchema>;

/** A problem with the request that the caller can fix. Safe to show to an agent or an app. */
export class InputError extends Error {
  override name = "InputError";
}

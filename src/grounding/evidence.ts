import {
  DeliveryQuoteSchema, PaymentQuoteSchema, QuoteCheckSchema, SearchResultSchema, VehicleListSchema, VehicleSchema,
  type DeliveryQuote, type PaymentQuote, type Vehicle,
} from "../domain/types.ts";
import { findNumbers } from "./numbers.ts";
import { maskFormatting } from "./text.ts";
import type { Transcript } from "./types.ts";

export interface Sourced<T> {
  value: T;
  toolCall: number;
}

/** Everything the agent was entitled to say, taken only from successful tool results. */
export interface Evidence {
  vehicles: Map<string, Sourced<Vehicle>>;
  payments: Sourced<PaymentQuote>[];
  deliveries: Sourced<DeliveryQuote>[];
  counts: Sourced<number>[];
  /** The cars each tool call returned together, by ID. */
  groups: string[][];
  /** Search limits the agent passed to a tool, such as a maximum price. Only used to recognize a repeated budget. */
  searchLimits: number[];
  /** Every number the customer typed. These are inputs, never proof of our prices. */
  customerNumbers: number[];
}

export function collectEvidence(transcript: Transcript): Evidence {
  const evidence: Evidence = {
    vehicles: new Map(), payments: [], deliveries: [], counts: [], groups: [], searchLimits: [],
    customerNumbers: transcript.userMessages.flatMap((message) => findNumbers(maskFormatting(message)).map((n) => n.value)),
  };
  const addVehicle = (value: Vehicle, toolCall: number) => {
    if (!evidence.vehicles.has(value.id)) evidence.vehicles.set(value.id, { value, toolCall });
  };
  const addPayment = (value: PaymentQuote, toolCall: number) => {
    addVehicle(value.vehicle, toolCall);
    evidence.payments.push({ value, toolCall });
  };
  const addDelivery = (value: DeliveryQuote, toolCall: number) => {
    addVehicle(value.vehicle, toolCall);
    evidence.deliveries.push({ value, toolCall });
  };

  transcript.toolCalls.forEach(({ name, input, result, isError }, toolCall) => {
    if (isError) return;
    switch (name) {
      case "search_vehicles": {
        const parsed = SearchResultSchema.safeParse(result);
        if (!parsed.success) return;
        parsed.data.vehicles.forEach((v) => addVehicle(v, toolCall));
        evidence.groups.push(parsed.data.vehicles.map((v) => v.id));
        evidence.counts.push({ value: parsed.data.total, toolCall }, { value: parsed.data.vehicles.length, toolCall });
        const { minPrice, maxPrice, maxMileage } = (input ?? {}) as Record<string, unknown>;
        for (const limit of [minPrice, maxPrice, maxMileage]) if (typeof limit === "number") evidence.searchLimits.push(limit);
        return;
      }
      case "get_vehicle": {
        const parsed = VehicleSchema.safeParse(result);
        if (parsed.success) addVehicle(parsed.data, toolCall);
        return;
      }
      case "compare_vehicles": {
        const parsed = VehicleListSchema.safeParse(result);
        if (!parsed.success) return;
        parsed.data.vehicles.forEach((v) => addVehicle(v, toolCall));
        evidence.groups.push(parsed.data.vehicles.map((v) => v.id));
        return;
      }
      case "estimate_payment": {
        const parsed = PaymentQuoteSchema.safeParse(result);
        if (parsed.success) addPayment(parsed.data, toolCall);
        return;
      }
      case "estimate_delivery": {
        const parsed = DeliveryQuoteSchema.safeParse(result);
        if (parsed.success) addDelivery(parsed.data, toolCall);
        return;
      }
      case "verify_quote": {
        // An expired or changed quote holds old numbers, so only a valid one counts.
        const parsed = QuoteCheckSchema.safeParse(result);
        if (!parsed.success || parsed.data.status !== "valid") return;
        if (parsed.data.payment) addPayment(parsed.data.payment, toolCall);
        if (parsed.data.delivery) addDelivery(parsed.data.delivery, toolCall);
      }
    }
  });
  return evidence;
}

import { generateInventory } from "../data/generate.ts";
import { decodeQuote, encodeQuote, quoteSecret, type QuoteInputs } from "../quotes/token.ts";
import { calculateLoan } from "./payment.ts";
import { REGION_OF } from "./states.ts";
import {
  InputError,
  type BodyStyle, type DeliveryQuote, type Fuel, type PaymentQuote, type QuoteCheck, type SearchResult, type Vehicle,
} from "./types.ts";

export const QUOTE_VALID_DAYS = 3;
const DAY_MS = 86_400_000;

export interface SearchFilters {
  make?: string;
  model?: string;
  bodyStyle?: BodyStyle;
  fuel?: Fuel;
  minPrice?: number;
  maxPrice?: number;
  minYear?: number;
  maxMileage?: number;
  sortBy?: "price" | "mileage" | "newest";
  limit?: number;
}

export interface PaymentRequest {
  vehicleId: string;
  downPayment: number;
  aprPercent: number;
  termMonths: number;
  salesTaxPercent?: number | null;
  fees?: number | null;
}

export interface StoreOptions {
  inventory?: Vehicle[];
  now?: () => Date;
  secret?: string;
  baseUrl?: string;
}

export type Store = ReturnType<typeof createStore>;

/** Everything the MCP server, the GraphQL API and the web page can ask for. Read-only. */
export function createStore(options: StoreOptions = {}) {
  const inventory = options.inventory ?? generateInventory();
  const now = options.now ?? (() => new Date());
  const secret = options.secret ?? quoteSecret();
  const baseUrl = (options.baseUrl ?? process.env.PUBLIC_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const byId = new Map(inventory.map((vehicle) => [vehicle.id, vehicle]));

  function getVehicle(id: string): Vehicle {
    const vehicle = byId.get(id.trim().toUpperCase());
    if (!vehicle) throw new InputError(`No vehicle has the ID ${id}. Use an ID returned by a search.`);
    return vehicle;
  }

  function search(filters: SearchFilters): SearchResult {
    const limit = filters.limit ?? 5;
    if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw new InputError("The limit must be 1 to 20.");
    const same = (a: string, b?: string) => b === undefined || a.toLowerCase() === b.trim().toLowerCase();

    const matches = inventory.filter(
      (v) =>
        same(v.make, filters.make) &&
        same(v.model, filters.model) &&
        same(v.bodyStyle, filters.bodyStyle) &&
        same(v.fuel, filters.fuel) &&
        v.price >= (filters.minPrice ?? 0) &&
        v.price <= (filters.maxPrice ?? Infinity) &&
        v.year >= (filters.minYear ?? 0) &&
        v.mileage <= (filters.maxMileage ?? Infinity),
    );
    const order = {
      price: (a: Vehicle, b: Vehicle) => a.price - b.price,
      mileage: (a: Vehicle, b: Vehicle) => a.mileage - b.mileage,
      newest: (a: Vehicle, b: Vehicle) => b.year - a.year,
    }[filters.sortBy ?? "price"];
    // The ID breaks ties, so the same search always gives the same order.
    matches.sort((a, b) => order(a, b) || a.id.localeCompare(b.id));
    return { total: matches.length, vehicles: matches.slice(0, limit) };
  }

  function compare(ids: string[]): { vehicles: Vehicle[] } {
    const unique = [...new Set(ids.map((id) => id.trim().toUpperCase()))];
    if (unique.length < 2 || unique.length > 4) throw new InputError("Compare 2 to 4 different vehicles.");
    return { vehicles: unique.map(getVehicle) };
  }

  function quoteHeader(inputs: QuoteInputs) {
    const quoteId = encodeQuote(inputs, secret);
    return {
      quoteId,
      verifyUrl: `${baseUrl}/q/${quoteId}`,
      issuedAt: new Date(inputs.issuedAt * 1000).toISOString(),
      validUntil: new Date(inputs.issuedAt * 1000 + QUOTE_VALID_DAYS * DAY_MS).toISOString(),
    };
  }

  function buildPayment(inputs: Extract<QuoteInputs, { kind: "payment" }>): PaymentQuote {
    return {
      ...quoteHeader(inputs),
      vehicle: { ...getVehicle(inputs.vehicleId), price: inputs.price },
      downPayment: inputs.down,
      aprPercent: inputs.apr,
      termMonths: inputs.term,
      ...calculateLoan({
        price: inputs.price, downPayment: inputs.down, aprPercent: inputs.apr,
        termMonths: inputs.term, salesTaxPercent: inputs.taxPercent, fees: inputs.fees,
      }),
    };
  }

  function buildDelivery(inputs: Extract<QuoteInputs, { kind: "delivery" }>): DeliveryQuote {
    const vehicle = { ...getVehicle(inputs.vehicleId), price: inputs.price };
    // Made-up rule: same state, same region, or across the country.
    const [minDays, maxDays] =
      vehicle.locatedIn === inputs.state ? [1, 2]
      : REGION_OF[vehicle.locatedIn] === REGION_OF[inputs.state] ? [3, 5]
      : [7, 10];
    return { ...quoteHeader(inputs), vehicle, destinationState: inputs.state, minDays: minDays!, maxDays: maxDays! };
  }

  const nowSeconds = () => Math.floor(now().getTime() / 1000);

  function estimatePayment(request: PaymentRequest): PaymentQuote {
    const vehicle = getVehicle(request.vehicleId);
    return buildPayment({
      kind: "payment", vehicleId: vehicle.id, price: vehicle.price, down: request.downPayment, apr: request.aprPercent,
      term: request.termMonths, taxPercent: request.salesTaxPercent ?? null, fees: request.fees ?? null, issuedAt: nowSeconds(),
    });
  }

  function estimateDelivery(request: { vehicleId: string; destinationState: string }): DeliveryQuote {
    const vehicle = getVehicle(request.vehicleId);
    const state = request.destinationState.trim().toUpperCase();
    if (!REGION_OF[state]) throw new InputError("Use a two-letter US state code, such as AZ.");
    return buildDelivery({ kind: "delivery", vehicleId: vehicle.id, price: vehicle.price, state, issuedAt: nowSeconds() });
  }

  function verifyQuote(quoteId: string): QuoteCheck {
    const inputs = decodeQuote(quoteId.trim(), secret);
    if (!inputs) return { status: "invalid", message: "This quote did not come from us, or it was changed. Don't rely on it." };

    const current = byId.get(inputs.vehicleId);
    if (!current) return { status: "changed", message: "This car is no longer for sale." };

    const quote = inputs.kind === "payment" ? { payment: buildPayment(inputs) } : { delivery: buildDelivery(inputs) };
    if (nowSeconds() * 1000 >= inputs.issuedAt * 1000 + QUOTE_VALID_DAYS * DAY_MS) {
      return { status: "expired", message: "This quote was real, but it has expired. Ask for a new one.", ...quote };
    }
    if (current.price !== inputs.price) {
      return { status: "changed", message: "The price of this car has changed since this quote. Ask for a new one.", ...quote };
    }
    return { status: "valid", message: "This quote came from us and is still current.", ...quote };
  }

  return { search, getVehicle, compare, estimatePayment, estimateDelivery, verifyQuote };
}

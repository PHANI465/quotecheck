import { createStore, type Store } from "../domain/store.ts";
import type { DeliveryQuote, PaymentQuote, SearchResult, Vehicle } from "../domain/types.ts";
import type { ProblemCode, ToolCall, Transcript } from "../grounding/types.ts";

/** A hand-written answer built on real tool results, with the verdict a careful reader would give. */
export interface EvalCase {
  id: string;
  title: string;
  transcript: Transcript;
  /** Null means the answer is right. Otherwise, the problem that must be reported. */
  expected: ProblemCode | null;
}

const EVAL_TIME = new Date("2026-12-23T12:00:00Z");
export const evalStore: Store = createStore({ secret: "eval", now: () => EVAL_TIME, baseUrl: "https://quotes.example" });

/** Calls the store the way an agent would and keeps a record for the transcript. */
export class Scenario {
  readonly calls: ToolCall[] = [];
  constructor(private store: Store = evalStore) {}

  private record<T>(name: string, input: unknown, run: () => T): T {
    const result = run();
    this.calls.push({ name, input, result, isError: false });
    return result;
  }
  search = (input: Parameters<Store["search"]>[0]): SearchResult => this.record("search_vehicles", input, () => this.store.search(input));
  get = (id: string): Vehicle => this.record("get_vehicle", { vehicleId: id }, () => this.store.getVehicle(id));
  compare = (ids: string[]) => this.record("compare_vehicles", { vehicleIds: ids }, () => this.store.compare(ids)).vehicles;
  pay = (id: string, downPayment: number, aprPercent: number, termMonths: number): PaymentQuote => {
    const input = { vehicleId: id, downPayment, aprPercent, termMonths };
    return this.record("estimate_payment", input, () => this.store.estimatePayment(input));
  };
  deliver = (id: string, destinationState: string): DeliveryQuote => {
    const input = { vehicleId: id, destinationState };
    return this.record("estimate_delivery", input, () => this.store.estimateDelivery(input));
  };
  fails(name: string, input: unknown, message: string) {
    this.calls.push({ name, input, result: message, isError: true });
  }
}

export function evalCase(
  id: string, title: string, expected: ProblemCode | null, customer: string | string[], answer: (s: Scenario) => string,
): EvalCase {
  const scenario = new Scenario();
  const text = answer(scenario);
  return { id, title, expected, transcript: { id, userMessages: [customer].flat(), toolCalls: scenario.calls, answer: text } };
}

export const usd = (value: number) =>
  value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(value) ? 0 : 2 });
export const num = (value: number) => value.toLocaleString("en-US");
export const nameOf = (v: Vehicle) => `${v.year} ${v.make} ${v.model} ${v.trim}`;

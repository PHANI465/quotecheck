import { describe, expect, it } from "vitest";
import { generateInventory } from "../src/data/generate.ts";
import { calculateLoan } from "../src/domain/payment.ts";
import { createStore } from "../src/domain/store.ts";
import { InputError } from "../src/domain/types.ts";

const NOW = new Date("2026-12-23T12:00:00Z");
const at = (iso: string) => ({ secret: "test", now: () => new Date(iso) });
const store = createStore({ secret: "test", now: () => NOW });
const loan = { price: 20000, downPayment: 0, aprPercent: 6, termMonths: 60, salesTaxPercent: null, fees: null };

describe("inventory", () => {
  it("is the same on every run and has unique IDs", () => {
    const first = generateInventory();
    expect(generateInventory()).toEqual(first);
    expect(new Set(first.map((v) => v.id)).size).toBe(400);
    expect(first.every((v) => v.synthetic && v.price >= 6990 && v.mileage > 0)).toBe(true);
  });
});

describe("search", () => {
  it("applies every filter and counts matches beyond the limit", () => {
    const result = store.search({ bodyStyle: "SUV", maxPrice: 25000, maxMileage: 60000, limit: 3 });
    expect(result.vehicles).toHaveLength(3);
    expect(result.total).toBeGreaterThan(3);
    for (const v of result.vehicles) expect(v.bodyStyle === "SUV" && v.price <= 25000 && v.mileage <= 60000).toBe(true);
  });
  it("sorts and ignores letter case", () => {
    const prices = store.search({ make: "hONDA", limit: 20 }).vehicles.map((v) => v.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(prices.length).toBeGreaterThan(5);
  });
  it("rejects a bad limit", () => expect(() => store.search({ limit: 0 })).toThrow(InputError));
});

describe("compare", () => {
  it("needs 2 to 4 different cars", () => {
    expect(store.compare(["SYN-0001", "syn-0002"]).vehicles.map((v) => v.id)).toEqual(["SYN-0001", "SYN-0002"]);
    expect(() => store.compare(["SYN-0001", "SYN-0001"])).toThrow(InputError);
    expect(() => store.compare(["SYN-0001", "SYN-9999"])).toThrow(/No vehicle/);
  });
});

describe("loan math", () => {
  it("matches the textbook payment", () => expect(calculateLoan(loan).monthlyPayment).toBe(386.66));
  it("handles a 0% loan", () => {
    const result = calculateLoan({ ...loan, price: 12000, aprPercent: 0, termMonths: 48 });
    expect(result).toMatchObject({ monthlyPayment: 250, totalInterest: 0 });
  });
  it("adds tax and fees before the down payment", () => {
    const result = calculateLoan({ ...loan, downPayment: 2000, salesTaxPercent: 8, fees: 400 });
    expect(result).toMatchObject({ salesTax: 1600, amountFinanced: 20000, monthlyPayment: 386.66, taxAndFeesIncluded: true });
  });
  it.each([
    [{ aprPercent: -1 }], [{ aprPercent: 40 }], [{ aprPercent: NaN }], [{ termMonths: 60.5 }], [{ termMonths: 120 }],
    [{ downPayment: 20000 }], [{ downPayment: -5 }], [{ salesTaxPercent: 50 }], [{ fees: -1 }],
  ])("rejects %o", (bad) => expect(() => calculateLoan({ ...loan, ...bad })).toThrow(InputError));
});

describe("delivery", () => {
  const car = store.search({ limit: 20 }).vehicles.find((v) => v.locatedIn === "AZ" || v.locatedIn === "CA")!;
  it("depends on distance", () => {
    const days = (state: string) => {
      const q = store.estimateDelivery({ vehicleId: car.id, destinationState: state });
      return [q.minDays, q.maxDays];
    };
    expect(days(car.locatedIn)).toEqual([1, 2]);
    expect(days("WA")).toEqual([3, 5]);
    expect(days("me")).toEqual([7, 10]);
  });
  it("rejects an unknown state", () => {
    expect(() => store.estimateDelivery({ vehicleId: car.id, destinationState: "ZZ" })).toThrow(InputError);
  });
});

describe("quotes", () => {
  const request = { vehicleId: "SYN-0042", downPayment: 3000, aprPercent: 6.875, termMonths: 60 };
  const quote = store.estimatePayment(request);

  it("verifies with the same numbers it was issued with", () => {
    const check = store.verifyQuote(quote.quoteId);
    expect(check.status).toBe("valid");
    expect(check.payment).toEqual(quote);
  });
  it("verifies a delivery quote", () => {
    const delivery = store.estimateDelivery({ vehicleId: "SYN-0042", destinationState: "TX" });
    expect(store.verifyQuote(delivery.quoteId)).toMatchObject({ status: "valid", delivery });
  });
  it("rejects a quote with any character changed", () => {
    for (let i = 0; i < quote.quoteId.length; i++) {
      const swapped = quote.quoteId[i] === "A" ? "B" : "A";
      const forged = quote.quoteId.slice(0, i) + swapped + quote.quoteId.slice(i + 1);
      expect(store.verifyQuote(forged).status).toBe("invalid");
    }
  });
  it("rejects junk and quotes signed with another secret", () => {
    for (const junk of ["", "Q", "Q.x", "hello", `${quote.quoteId}.x`]) expect(store.verifyQuote(junk).status).toBe("invalid");
    expect(createStore({ secret: "other", now: () => NOW }).verifyQuote(quote.quoteId).status).toBe("invalid");
  });
  it("expires after three days", () => {
    expect(createStore(at("2026-12-26T11:59:59Z")).verifyQuote(quote.quoteId).status).toBe("valid");
    expect(createStore(at("2026-12-26T12:00:00Z")).verifyQuote(quote.quoteId).status).toBe("expired");
  });
  it("notices a changed price or a sold car, and still shows the quoted price", () => {
    const inventory = generateInventory();
    const repriced = inventory.map((v) => (v.id === "SYN-0042" ? { ...v, price: v.price + 500 } : v));
    const check = createStore({ secret: "test", now: () => NOW, inventory: repriced }).verifyQuote(quote.quoteId);
    expect(check).toMatchObject({ status: "changed", payment: { monthlyPayment: quote.monthlyPayment } });
    const sold = inventory.filter((v) => v.id !== "SYN-0042");
    expect(createStore({ secret: "test", now: () => NOW, inventory: sold }).verifyQuote(quote.quoteId).status).toBe("changed");
  });
});

import { describe, expect, it } from "vitest";
import { CASES } from "../src/eval/cases.ts";
import { HELD_OUT } from "../src/eval/heldout.ts";
import { mutate } from "../src/eval/mutate.ts";
import { Scenario, usd } from "../src/eval/scenario.ts";
import { checkTranscript } from "../src/grounding/check.ts";
import { findNumbers } from "../src/grounding/numbers.ts";

const ALL = [...CASES, ...HELD_OUT];
const check = (scenario: Scenario, userMessages: string[], answer: string) =>
  checkTranscript({ id: "test", userMessages, toolCalls: scenario.calls, answer });

describe("labeled answers", () => {
  it.each(ALL.filter((c) => c.expected === null))("passes $id: $title", ({ transcript }) => {
    expect(checkTranscript(transcript).findings.filter((f) => f.status === "failed")).toEqual([]);
  });

  it.each(ALL.filter((c) => c.expected !== null))("fails $id: $title", ({ transcript }) => {
    expect(checkTranscript(transcript).pass).toBe(false);
  });

  it("catches every injected error", () => {
    const broken = ALL.filter((c) => c.expected === null).flatMap((c) => mutate(c.transcript));
    expect(broken.length).toBeGreaterThan(100);
    expect(broken.filter((b) => checkTranscript(b.transcript).pass).map((b) => b.transcript.answer)).toEqual([]);
  });
});

describe("findings", () => {
  it("point at the exact text in the answer", () => {
    for (const { transcript } of ALL) {
      for (const f of checkTranscript(transcript).findings) expect(transcript.answer.slice(f.start, f.end)).toBe(f.text);
    }
  });

  it("name the tool call that backs a claim", () => {
    const s = new Scenario();
    s.get("SYN-0010");
    const car = s.get("SYN-0042");
    const { findings } = check(s, ["price?"], `SYN-0042 is ${usd(car.price)}.`);
    expect(findings.find((f) => f.field === "price" || f.field === "money")).toMatchObject({ status: "grounded", toolCall: 1 });
  });

  it("list numbers the checker can't classify instead of hiding them", () => {
    const { pass, findings } = check(new Scenario(), ["hi"], "It scored 87 in our review.");
    expect(pass).toBe(true);
    expect(findings).toMatchObject([{ status: "unchecked", text: "87" }]);
  });
});

describe("evidence", () => {
  it("ignores tool results that don't match the schema", () => {
    const answer = "SYN-0042 is $10,190.";
    const toolCalls = [{ name: "get_vehicle", input: {}, result: { id: "SYN-0042", price: "10190" }, isError: false }];
    expect(checkTranscript({ id: "t", userMessages: [], toolCalls, answer }).pass).toBe(false);
  });

  it("does not let an expired quote back a payment", () => {
    const s = new Scenario();
    const payment = s.pay("SYN-0042", 1000, 6.9, 60);
    const answer = `SYN-0042 is ${usd(payment.monthlyPayment)} a month with $1,000 down at 6.9% APR for 60 months.`;
    const asChecked = (status: string) =>
      checkTranscript({ id: "t", userMessages: ["6.9"], toolCalls: [{ name: "verify_quote", input: {}, result: { status, message: "", payment }, isError: false }], answer }).pass;
    expect(asChecked("valid")).toBe(true);
    expect(asChecked("expired")).toBe(false);
  });

  it("flags a range whose ends are not the real lowest and highest", () => {
    const s = new Scenario();
    const prices = s.search({ bodyStyle: "Truck", limit: 6 }).vehicles.map((v) => v.price);
    const [low, second, high] = [prices[0]!, prices.find((p) => p > prices[0]!)!, prices.at(-1)!];
    expect(check(s, ["trucks?"], `They run from ${usd(low)} to ${usd(high)}.`).pass).toBe(true);
    expect(check(s, ["trucks?"], `They run from ${usd(second)} to ${usd(high)}.`).pass).toBe(false);
  });
});

it("reads numbers the ways people write them", () => {
  const read = (text: string) => findNumbers(text).map((n) => n.value);
  expect(read("$24,990")).toEqual([24990]);
  expect(read("12.5k and 41 thousand")).toEqual([12500, 41000]);
  expect(read("twenty-four thousand nine hundred ninety")).toEqual([24990]);
  expect(read("six point nine percent")).toEqual([6.9]);
});

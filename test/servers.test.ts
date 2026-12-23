import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { createYoga } from "graphql-yoga";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createStore } from "../src/domain/store.ts";
import { createGraphqlSchema } from "../src/graphql/schema.ts";
import { createMcpServer } from "../src/mcp/server.ts";

const store = createStore({ secret: "test", now: () => new Date("2026-12-23T12:00:00Z") });
const handler = createMcpHandler(() => createMcpServer(store));
const client = new Client({ name: "test", version: "1.0.0" }, { versionNegotiation: { mode: "auto" } });
const yoga = createYoga({ schema: createGraphqlSchema(store), logging: false });

beforeAll(() =>
  client.connect(
    new StreamableHTTPClientTransport(new URL("http://test.local/mcp"), {
      fetch: (url, init) => handler.fetch(new Request(url, init)),
    }),
  ),
);
afterAll(async () => {
  await client.close();
  await handler.close();
});

async function graphql(query: string, variables = {}) {
  const response = await yoga.fetch("http://test.local/graphql", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  return response.json();
}

const payment = { vehicleId: "SYN-0042", downPayment: 1000, aprPercent: 6.9, termMonths: 60 };

describe("MCP server", () => {
  it("offers six tools, all marked read-only", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "compare_vehicles", "estimate_delivery", "estimate_payment", "get_vehicle", "search_vehicles", "verify_quote",
    ]);
    expect(tools.every((t) => t.annotations?.readOnlyHint === true && t.outputSchema)).toBe(true);
  });

  it("returns what the store returns, for every tool", async () => {
    const quote = store.estimatePayment(payment);
    const calls: [string, Record<string, unknown>, unknown][] = [
      ["search_vehicles", { bodyStyle: "Truck", limit: 2 }, store.search({ bodyStyle: "Truck", limit: 2 })],
      ["get_vehicle", { vehicleId: "SYN-0042" }, store.getVehicle("SYN-0042")],
      ["compare_vehicles", { vehicleIds: ["SYN-0001", "SYN-0002"] }, store.compare(["SYN-0001", "SYN-0002"])],
      ["estimate_payment", payment, quote],
      ["estimate_delivery", { vehicleId: "SYN-0042", destinationState: "AZ" }, store.estimateDelivery({ vehicleId: "SYN-0042", destinationState: "AZ" })],
      ["verify_quote", { quoteId: quote.quoteId }, store.verifyQuote(quote.quoteId)],
    ];
    for (const [name, args, expected] of calls) {
      const result = await client.callTool({ name, arguments: args });
      expect(result.isError ?? false, name).toBe(false);
      expect(result.structuredContent, name).toEqual(expected);
    }
  });

  it("explains bad input so the agent can recover", async () => {
    const missing = await client.callTool({ name: "get_vehicle", arguments: { vehicleId: "SYN-9999" } });
    expect(missing).toMatchObject({ isError: true, content: [{ text: expect.stringContaining("SYN-9999") }] });
    const badTerm = await client.callTool({ name: "estimate_payment", arguments: { ...payment, termMonths: 500 } });
    expect(badTerm.isError).toBe(true);
  });

  it("runs over stdio, the way a desktop assistant starts it", async () => {
    const stdio = new Client({ name: "test", version: "1.0.0" });
    await stdio.connect(new StdioClientTransport({ command: process.execPath, args: ["--import", "tsx", "src/mcp/stdio.ts"], stderr: "ignore" }));
    const result = await stdio.callTool({ name: "get_vehicle", arguments: { vehicleId: "SYN-0042" } });
    await stdio.close();
    expect(result.structuredContent).toEqual(store.getVehicle("SYN-0042"));
  }, 30_000);
});

describe("GraphQL API", () => {
  it("gives the same payment as the MCP server", async () => {
    const query = `query ($input: PaymentInput!) { payment(input: $input) { quoteId monthlyPayment totalInterest amountFinanced } }`;
    const app = (await graphql(query, { input: payment })).data.payment;
    const agent = (await client.callTool({ name: "estimate_payment", arguments: payment })).structuredContent;
    expect(agent).toMatchObject(app);
  });

  it("answers every query", async () => {
    const { data, errors } = await graphql(`{
      vehicles(filters: { bodyStyle: SUV, maxPrice: 25000, make: null, limit: 2 }) { total vehicles { id price } }
      vehicle(id: "SYN-0042") { id make }
      compare(ids: ["SYN-0001", "SYN-0002"]) { id }
      delivery(vehicleId: "SYN-0042", destinationState: "OH") { minDays maxDays }
      verifyQuote(quoteId: "junk") { status }
    }`);
    expect(errors).toBeUndefined();
    expect(data.vehicles.vehicles).toHaveLength(2);
    expect(data).toMatchObject({ vehicle: { id: "SYN-0042" }, delivery: { minDays: 1, maxDays: 2 }, verifyQuote: { status: "invalid" } });
  });

  it("returns BAD_USER_INPUT for bad input", async () => {
    const { errors } = await graphql(`{ vehicle(id: "SYN-9999") { id } }`);
    expect(errors[0]).toMatchObject({ message: expect.stringContaining("SYN-9999"), extensions: { code: "BAD_USER_INPUT" } });
  });
});

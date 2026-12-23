import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Store } from "../domain/store.ts";
import {
  BODY_STYLES, DeliveryQuoteSchema, FUELS, InputError, PaymentQuoteSchema, QuoteCheckSchema, SearchResultSchema,
  VehicleListSchema, VehicleSchema,
} from "../domain/types.ts";

export const INSTRUCTIONS = `This server gives read-only access to a synthetic used-car inventory. None of the cars are real.

When you answer a customer:
- Only state prices, payments, mileage, delivery times and vehicle IDs that a tool returned. Do not calculate a payment yourself.
- Ask for the customer's APR. If you use an example rate, say it is an assumption.
- When you give a monthly payment, also state its APR, term and down payment, and share its verifyUrl.
- A price the customer mentions is not our price. Look it up.
- No tool covers returns, warranties or fees policy, so say you don't have that information.`;

const vehicleId = z.string().describe("Vehicle ID from a search result, such as SYN-0042");
const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };

export function createMcpServer(store: Store): McpServer {
  const server = new McpServer({ name: "quotecheck-inventory", version: "0.1.0" }, { instructions: INSTRUCTIONS });

  /** Problems the agent can fix go back as readable tool errors. Anything else is a bug and stays private. */
  const answer = async <T extends object>(run: () => T) => {
    try {
      const result = run();
      return { content: [{ type: "text" as const, text: JSON.stringify(result) }], structuredContent: { ...result } };
    } catch (error) {
      if (!(error instanceof InputError)) console.error(error);
      const text = error instanceof InputError ? error.message : "Something went wrong on our side. Try again.";
      return { content: [{ type: "text" as const, text }], isError: true };
    }
  };

  server.registerTool(
    "search_vehicles",
    {
      title: "Search vehicles",
      description: "Find cars for sale. Returns the matching cars and how many match in total.",
      inputSchema: z.object({
        make: z.string().optional(),
        model: z.string().optional().describe("Model only, such as CR-V"),
        bodyStyle: z.enum(BODY_STYLES).optional(),
        fuel: z.enum(FUELS).optional(),
        minPrice: z.number().nonnegative().optional(),
        maxPrice: z.number().nonnegative().optional(),
        minYear: z.number().int().optional(),
        maxMileage: z.number().nonnegative().optional(),
        sortBy: z.enum(["price", "mileage", "newest"]).optional().describe("Lowest price first by default"),
        limit: z.number().int().min(1).max(20).optional().describe("How many cars to return, 5 by default"),
      }),
      outputSchema: SearchResultSchema,
      annotations: readOnly,
    },
    (filters) => answer(() => store.search(filters)),
  );

  server.registerTool(
    "get_vehicle",
    {
      title: "Get one vehicle",
      description: "Look up one car by its ID.",
      inputSchema: z.object({ vehicleId }),
      outputSchema: VehicleSchema,
      annotations: readOnly,
    },
    (input) => answer(() => store.getVehicle(input.vehicleId)),
  );

  server.registerTool(
    "compare_vehicles",
    {
      title: "Compare vehicles",
      description: "Get 2 to 4 cars side by side.",
      inputSchema: z.object({ vehicleIds: z.array(vehicleId).min(2).max(4) }),
      outputSchema: VehicleListSchema,
      annotations: readOnly,
    },
    (input) => answer(() => store.compare(input.vehicleIds)),
  );

  server.registerTool(
    "estimate_payment",
    {
      title: "Estimate a monthly payment",
      description:
        "Calculate a monthly loan payment for one car. Returns a signed quote with a link the customer can use to confirm it. The APR should come from the customer.",
      inputSchema: z.object({
        vehicleId,
        downPayment: z.number().nonnegative().describe("Dollars. Use 0 for no down payment"),
        aprPercent: z.number().min(0).max(36).describe("6.9 means 6.9%"),
        termMonths: z.number().int().min(12).max(84),
        salesTaxPercent: z.number().min(0).max(15).optional(),
        fees: z.number().min(0).max(5000).optional().describe("Dollars"),
      }),
      outputSchema: PaymentQuoteSchema,
      annotations: readOnly,
    },
    (input) => answer(() => store.estimatePayment(input)),
  );

  server.registerTool(
    "estimate_delivery",
    {
      title: "Estimate delivery",
      description: "Estimate how many calendar days it takes to deliver one car to a US state. Returns a signed quote.",
      inputSchema: z.object({ vehicleId, destinationState: z.string().describe("Two-letter state code, such as AZ") }),
      outputSchema: DeliveryQuoteSchema,
      annotations: readOnly,
    },
    (input) => answer(() => store.estimateDelivery(input)),
  );

  server.registerTool(
    "verify_quote",
    {
      title: "Verify a quote",
      description: "Check whether a quote ID was issued by this server, and whether it is still current.",
      inputSchema: z.object({ quoteId: z.string() }),
      outputSchema: QuoteCheckSchema,
      annotations: readOnly,
    },
    (input) => answer(() => store.verifyQuote(input.quoteId)),
  );

  return server;
}

import { createGraphQLError, createSchema } from "graphql-yoga";
import type { PaymentRequest, SearchFilters, Store } from "../domain/store.ts";
import { InputError } from "../domain/types.ts";

const typeDefs = /* GraphQL */ `
  enum BodyStyle { SUV Sedan Truck Minivan }
  enum Fuel { Gas Hybrid Electric }
  enum SortBy { price mileage newest }
  enum QuoteStatus { valid expired changed invalid }

  type Vehicle {
    id: ID!
    year: Int!
    make: String!
    model: String!
    trim: String!
    bodyStyle: BodyStyle!
    fuel: Fuel!
    color: String!
    mileage: Int!
    "Dollars, before tax and fees"
    price: Float!
    locatedIn: String!
    synthetic: Boolean!
  }

  type SearchResult {
    "How many cars match, including any not listed here"
    total: Int!
    vehicles: [Vehicle!]!
  }

  type PaymentQuote {
    quoteId: ID!
    verifyUrl: String!
    issuedAt: String!
    validUntil: String!
    vehicle: Vehicle!
    downPayment: Float!
    aprPercent: Float!
    termMonths: Int!
    salesTax: Float!
    fees: Float!
    taxAndFeesIncluded: Boolean!
    amountFinanced: Float!
    monthlyPayment: Float!
    totalInterest: Float!
    totalOfPayments: Float!
  }

  type DeliveryQuote {
    quoteId: ID!
    verifyUrl: String!
    issuedAt: String!
    validUntil: String!
    vehicle: Vehicle!
    destinationState: String!
    minDays: Int!
    maxDays: Int!
  }

  type QuoteCheck {
    status: QuoteStatus!
    message: String!
    payment: PaymentQuote
    delivery: DeliveryQuote
  }

  input SearchFilters {
    make: String
    model: String
    bodyStyle: BodyStyle
    fuel: Fuel
    minPrice: Float
    maxPrice: Float
    minYear: Int
    maxMileage: Int
    sortBy: SortBy
    limit: Int
  }

  input PaymentInput {
    vehicleId: ID!
    downPayment: Float!
    aprPercent: Float!
    termMonths: Int!
    salesTaxPercent: Float
    fees: Float
  }

  type Query {
    vehicles(filters: SearchFilters): SearchResult!
    vehicle(id: ID!): Vehicle!
    compare(ids: [ID!]!): [Vehicle!]!
    payment(input: PaymentInput!): PaymentQuote!
    delivery(vehicleId: ID!, destinationState: String!): DeliveryQuote!
    verifyQuote(quoteId: ID!): QuoteCheck!
  }
`;

/** GraphQL sends null for a cleared field. The store expects it to be missing. */
const withoutNulls = <T extends object>(input: T | null | undefined) =>
  Object.fromEntries(Object.entries(input ?? {}).filter(([, value]) => value !== null)) as T;

/** Shows the caller what to fix. Yoga hides the message of any other error. */
function orBadInput<T>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    if (error instanceof InputError) throw createGraphQLError(error.message, { extensions: { code: "BAD_USER_INPUT" } });
    throw error;
  }
}

export const createGraphqlSchema = (store: Store) =>
  createSchema({
    typeDefs,
    resolvers: {
      Query: {
        vehicles: (_: unknown, args: { filters?: SearchFilters }) => orBadInput(() => store.search(withoutNulls(args.filters))),
        vehicle: (_: unknown, args: { id: string }) => orBadInput(() => store.getVehicle(args.id)),
        compare: (_: unknown, args: { ids: string[] }) => orBadInput(() => store.compare(args.ids).vehicles),
        payment: (_: unknown, args: { input: PaymentRequest }) => orBadInput(() => store.estimatePayment(args.input)),
        delivery: (_: unknown, args: { vehicleId: string; destinationState: string }) => orBadInput(() => store.estimateDelivery(args)),
        verifyQuote: (_: unknown, args: { quoteId: string }) => orBadInput(() => store.verifyQuote(args.quoteId)),
      },
    },
  });

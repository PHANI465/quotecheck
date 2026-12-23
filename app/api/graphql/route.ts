import { createYoga } from "graphql-yoga";
import { createGraphqlSchema } from "../../../src/graphql/schema.ts";
import { getStore } from "../../store.ts";

const yoga = createYoga({
  schema: () => createGraphqlSchema(getStore()),
  graphqlEndpoint: "/api/graphql",
  fetchAPI: { Response },
});
const handle = (request: Request) => yoga.fetch(request);

export { handle as GET, handle as OPTIONS, handle as POST };

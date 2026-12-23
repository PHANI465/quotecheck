import { createStore, type Store } from "../src/domain/store.ts";

let store: Store | undefined;

/** One store for the page, the MCP server and the GraphQL API. Created on first use, so a build needs no secret. */
export function getStore(): Store {
  return (store ??= createStore());
}

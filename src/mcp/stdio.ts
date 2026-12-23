import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createStore } from "../domain/store.ts";
import { createMcpServer } from "./server.ts";

const store = createStore();
const handle = serveStdio(() => createMcpServer(store));
process.on("SIGINT", () => void handle.close());
// stdout carries the protocol, so messages for people go to stderr.
console.error("quotecheck MCP server is ready");

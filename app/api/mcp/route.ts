import { createMcpHandler } from "@modelcontextprotocol/server";
import { createMcpServer } from "../../../src/mcp/server.ts";
import { getStore } from "../../store.ts";

const handler = createMcpHandler(() => createMcpServer(getStore()));
const handle = (request: Request) => handler.fetch(request);

export { handle as DELETE, handle as GET, handle as POST };

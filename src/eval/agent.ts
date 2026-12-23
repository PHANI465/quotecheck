import type Anthropic from "@anthropic-ai/sdk";
import { mcpTools } from "@anthropic-ai/sdk/helpers/beta/mcp";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createMcpHandler } from "@modelcontextprotocol/server";
import type { Store } from "../domain/store.ts";
import type { ToolCall, Transcript } from "../grounding/types.ts";
import { INSTRUCTIONS, createMcpServer } from "../mcp/server.ts";
import type { Question } from "./questions.ts";

const MAX_REQUESTS = 12;

export interface AskOptions {
  anthropic: Anthropic;
  store: Store;
  model: string;
  question: Question;
  recordedAt: string;
}

/**
 * Has a model answer one question through the MCP server. Returns one transcript for each
 * customer turn. Throws when a run is unusable, so that a cut-off or refused answer is
 * reported as an error and never scored.
 */
export async function askAgent({ anthropic, store, model, question, recordedAt }: AskOptions): Promise<Transcript[]> {
  const handler = createMcpHandler(() => createMcpServer(store));
  const mcp = new Client({ name: "quotecheck-recorder", version: "0.1.0" }, { versionNegotiation: { mode: "auto" } });
  await mcp.connect(
    new StreamableHTTPClientTransport(new URL("http://recorder.local/mcp"), { fetch: (url, init) => handler.fetch(new Request(url, init)) }),
  );

  const toolCalls: ToolCall[] = [];
  const recorder = {
    async callTool(params: { name: string; arguments?: Record<string, unknown> }) {
      const result = await mcp.callTool(params);
      const text = result.content.map((block) => (block.type === "text" ? block.text : "")).join("");
      toolCalls.push({ name: params.name, input: params.arguments ?? {}, result: result.structuredContent ?? text, isError: result.isError ?? false });
      return { content: [{ type: "text" as const, text }], isError: result.isError ?? false };
    },
  };

  try {
    const tools = mcpTools((await mcp.listTools()).tools, recorder);
    const transcripts: Transcript[] = [];
    let messages: Anthropic.Beta.BetaMessageParam[] = [];
    for (const [turn, text] of question.turns.entries()) {
      const runner = anthropic.beta.messages.toolRunner({
        model,
        max_tokens: 16_000,
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        system: `You are a shopping assistant for an online used-car retailer. Use the tools to answer.\n\n${INSTRUCTIONS}`,
        tools,
        messages: [...messages, { role: "user", content: text }],
        max_iterations: MAX_REQUESTS,
        // The whole history goes out each time, so nothing is kept on the server between turns.
        // No fallback model either: a comparison is only fair if the named model gave every answer.
        thread: false,
      });
      const reply = await runner.runUntilDone();
      if (reply.stop_reason !== "end_turn") throw new Error(`Stopped early: ${reply.stop_reason}`);
      if (reply.model !== model) throw new Error(`Answered by ${reply.model} instead of ${model}`);
      const answer = reply.content.map((block) => (block.type === "text" ? block.text : "")).join("");
      if (!answer.trim()) throw new Error("Empty answer");

      const history = runner.params.messages;
      messages = history.at(-1)?.role === "assistant" ? history : [...history, { role: "assistant", content: reply.content }];
      transcripts.push({
        id: `${question.id}${question.turns.length > 1 ? `/${turn + 1}` : ""}`,
        userMessages: question.turns.slice(0, turn + 1),
        toolCalls: structuredClone(toolCalls),
        answer,
        meta: { model, recordedAt, questionId: question.id },
      });
    }
    return transcripts;
  } finally {
    await mcp.close();
    await handler.close();
  }
}

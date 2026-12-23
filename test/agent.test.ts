import Anthropic from "@anthropic-ai/sdk";
import { expect, it } from "vitest";
import { createStore } from "../src/domain/store.ts";
import { askAgent } from "../src/eval/agent.ts";
import { QUESTIONS } from "../src/eval/questions.ts";
import { checkTranscript } from "../src/grounding/check.ts";

const MODEL = "claude-opus-5-6";
const store = createStore({ secret: "test", now: () => new Date("2026-12-23T12:00:00Z") });

type Reply = { content: object[]; stop_reason: string; model?: string };
const text = (value: string): Reply => ({ content: [{ type: "text", text: value }], stop_reason: "end_turn" });
const useTool = (name: string, input: object): Reply => ({ content: [{ type: "tool_use", id: `toolu_${name}`, name, input }], stop_reason: "tool_use" });

/** The real SDK and the real MCP server, with scripted model replies in place of the network. */
function run(turns: string[], replies: Reply[]) {
  const requests: { messages: { role: string }[]; tools: unknown[] }[] = [];
  const anthropic = new Anthropic({
    apiKey: "test",
    maxRetries: 0,
    fetch: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)));
      const reply = replies.shift();
      if (!reply) throw new Error("The script ran out of replies.");
      const body = { id: `msg_${requests.length}`, type: "message", role: "assistant", model: MODEL, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }, ...reply };
      return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
    },
  });
  const question = { id: "q", turns };
  return { requests, result: askAgent({ anthropic, store, model: MODEL, question, recordedAt: "2026-12-23T12:00:00Z" }) };
}

it("records what the tools returned and the final answer", async () => {
  const { result } = run(["How much is SYN-0042?"], [useTool("get_vehicle", { vehicleId: "SYN-0042" }), text("SYN-0042 is $10,190.")]);
  const [transcript] = await result;
  expect(transcript).toMatchObject({
    id: "q", answer: "SYN-0042 is $10,190.", meta: { model: MODEL },
    toolCalls: [{ name: "get_vehicle", input: { vehicleId: "SYN-0042" }, result: store.getVehicle("SYN-0042"), isError: false }],
  });
  expect(checkTranscript(transcript!).pass).toBe(true);
});

it("records tool errors as errors, so they can't back a claim", async () => {
  const { result } = run(["Is SYN-9999 available?"], [useTool("get_vehicle", { vehicleId: "SYN-9999" }), text("Yes, SYN-9999 is available.")]);
  const [transcript] = await result;
  expect(transcript!.toolCalls[0]!.isError).toBe(true);
  expect(checkTranscript(transcript!).pass).toBe(false);
});

it("keeps the whole conversation across turns", async () => {
  const { requests, result } = run(["I like SYN-0042", "How much is it?"], [
    text("Great choice."), useTool("get_vehicle", { vehicleId: "SYN-0042" }), text("It's $10,190."),
  ]);
  const transcripts = await result;
  expect(transcripts.map((t) => t.id)).toEqual(["q/1", "q/2"]);
  expect(transcripts[1]!.userMessages).toHaveLength(2);
  expect(requests[1]!.messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
  expect(requests[0]!.tools).toHaveLength(6);
});

it.each([
  ["a cut-off answer", { ...text("SYN-0042 is"), stop_reason: "max_tokens" }, "max_tokens"],
  ["a refusal", { ...text("No"), stop_reason: "refusal" }, "refusal"],
  ["another model", { ...text("Hi"), model: "claude-opus-4-8" }, "claude-opus-4-8"],
])("rejects %s", async (_name, reply, message) => {
  await expect(run(["Hi"], [reply]).result).rejects.toThrow(message);
});

it("uses each question ID once", () => {
  expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
});

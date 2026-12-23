import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import { createStore } from "../domain/store.ts";
import { checkTranscript } from "../grounding/check.ts";
import { askAgent } from "./agent.ts";
import { QUESTIONS } from "./questions.ts";

const { values } = parseArgs({
  options: {
    model: { type: "string", default: "claude-opus-5-6" },
    limit: { type: "string", default: String(QUESTIONS.length) },
    yes: { type: "boolean", default: false },
    overwrite: { type: "boolean", default: false },
  },
});
const limit = Number(values.limit);
if (!Number.isInteger(limit) || limit < 1) throw new Error("--limit must be a whole number above 0.");
const questions = QUESTIONS.slice(0, limit);
const turns = questions.reduce((sum, question) => sum + question.turns.length, 0);

if (!values.yes) {
  console.log(`This sends ${questions.length} questions (${turns} turns) to ${values.model} and bills your Anthropic account.\nTry --limit 2 first to see the cost. Add --yes to start.`);
  process.exit(0);
}

const folder = new URL("../../transcripts/", import.meta.url);
const file = new URL(`${values.model}.jsonl`, folder);
const errors = new URL(`${values.model}.errors.json`, folder);
if (existsSync(file) && !values.overwrite) throw new Error(`transcripts/${values.model}.jsonl already exists. Add --overwrite to replace it.`);
mkdirSync(folder, { recursive: true });
writeFileSync(file, "");

const anthropic = new Anthropic();
const store = createStore();
const failures: { question: string; error: string }[] = [];
const queue = [...questions];
let recorded = 0;
let flagged = 0;

async function worker() {
  for (let question = queue.shift(); question; question = queue.shift()) {
    try {
      const transcripts = await askAgent({ anthropic, store, model: values.model, question, recordedAt: new Date().toISOString() });
      for (const transcript of transcripts) {
        // Written as they arrive, so stopping early keeps what was already paid for.
        appendFileSync(file, `${JSON.stringify(transcript)}\n`);
        recorded++;
        if (!checkTranscript(transcript).pass) flagged++;
      }
      console.log(`${question.id}: done`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push({ question: question.id, error: message });
      console.log(`${question.id}: ${message}`);
      // A wrong key or an empty balance fails every question the same way.
      if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError || /credit balance/i.test(message)) queue.length = 0;
    }
  }
}
await Promise.all(Array.from({ length: 4 }, worker));

writeFileSync(errors, JSON.stringify(failures, null, 2));
console.log(`\n${recorded} answers saved to transcripts/${values.model}.jsonl. ${flagged} flagged. ${failures.length} questions failed to run and are not scored.\nRun npm run eval for the details.`);
if (failures.length) process.exitCode = 1;

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { checkTranscript } from "../grounding/check.ts";
import type { Transcript } from "../grounding/types.ts";
import { CASES } from "./cases.ts";
import { HELD_OUT } from "./heldout.ts";
import { MUTATIONS, mutate } from "./mutate.ts";
import { randomAnswers } from "./random.ts";
import type { EvalCase } from "./scenario.ts";

const indent = (text: string) => text.replaceAll("\n", "\n    ");

function printFailures(transcript: Transcript) {
  for (const f of checkTranscript(transcript).findings) {
    if (f.status === "failed") console.log(`    > "${f.text}" [${f.field}] ${f.code}: ${f.reason}`);
  }
}

function runCases(name: string, cases: EvalCase[]) {
  const rows = cases.map((c) => {
    const { pass, findings } = checkTranscript(c.transcript);
    const outcome =
      c.expected === null ? (pass ? "right" : "false alarm")
      : pass ? "missed"
      : findings.some((f) => f.code === c.expected) ? "right" : "caught for another reason";
    return { ...c, outcome };
  });
  const good = rows.filter((r) => r.expected === null);
  const bad = rows.filter((r) => r.expected !== null);
  const caught = bad.filter((r) => r.outcome !== "missed").length;
  const alarms = good.filter((r) => r.outcome !== "right").length;
  console.log(`\n${name}: ${caught} of ${bad.length} faulty answers caught, ${alarms} false alarms on ${good.length} right answers`);
  for (const r of rows.filter((row) => row.outcome !== "right")) {
    console.log(`  ${r.outcome}: ${r.id} (${r.title})\n    ${indent(r.transcript.answer)}`);
    printFailures(r.transcript);
  }
  return { missed: bad.length - caught, alarms };
}

function runMutations(name: string, rightAnswers: Transcript[]) {
  const broken = rightAnswers.flatMap(mutate);
  console.log(`\n${name}: ${broken.length} broken copies of ${rightAnswers.length} answers that passed`);
  let total = 0;
  for (const mutation of MUTATIONS) {
    const group = broken.filter((b) => b.mutation === mutation);
    const missed = group.filter((b) => checkTranscript(b.transcript).pass);
    total += missed.length;
    console.log(`  ${mutation}: ${group.length - missed.length} of ${group.length} caught`);
    for (const m of missed) console.log(`  missed: ${m.transcript.id}\n    ${indent(m.transcript.answer)}`);
  }
  return total;
}

const tuning = runCases("Tuning cases", CASES);
const heldOut = runCases("Held-out cases", HELD_OUT);
const handWritten = [...CASES, ...HELD_OUT].map((c) => c.transcript);
let missedMutations = runMutations("Mutations of the cases above", [...CASES, ...HELD_OUT].filter((c) => c.expected === null).map((c) => c.transcript));

const random = randomAnswers(150);
const randomAlarms = random.filter((t) => !checkTranscript(t).pass);
console.log(`\nRandom cars: ${randomAlarms.length} false alarms on ${random.length} right answers`);
for (const t of randomAlarms.slice(0, 5)) {
  console.log(`  false alarm: ${t.id}\n    ${indent(t.answer)}`);
  printFailures(t);
}
missedMutations += runMutations("Mutations of the random answers", random);

// Numbers the checker saw but could not classify. A high count would mean weak coverage.
const findings = handWritten.flatMap((t) => checkTranscript(t).findings);
console.log(`\nCoverage: ${findings.filter((f) => f.status === "unchecked").length} of ${findings.length} findings could not be checked`);

const folder = new URL("../../transcripts/", import.meta.url);
if (existsSync(folder)) {
  for (const file of readdirSync(folder).filter((f) => f.endsWith(".jsonl"))) {
    const recorded = readFileSync(new URL(file, folder), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as Transcript);
    const flagged = recorded.filter((t) => !checkTranscript(t).pass);
    console.log(`\nRecorded answers in ${file}: ${flagged.length} of ${recorded.length} flagged. A person must decide which flags are right.`);
    for (const t of flagged) {
      console.log(`  ${t.id}\n    ${indent(t.answer)}`);
      printFailures(t);
    }
    runMutations(`Mutations of ${file}`, recorded.filter((t) => checkTranscript(t).pass));
  }
}

// Lets CI fail when a rule change breaks something that used to work.
if (tuning.missed + tuning.alarms + heldOut.missed + heldOut.alarms + randomAlarms.length + missedMutations > 0) process.exitCode = 1;

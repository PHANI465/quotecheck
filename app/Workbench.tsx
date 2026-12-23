"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { checkTranscript } from "../src/grounding/check.ts";
import { collectEvidence } from "../src/grounding/evidence.ts";
import type { Finding, ProblemCode, Transcript } from "../src/grounding/types.ts";
import { Answer } from "./Answer.tsx";
import { Sticker } from "./Sticker.tsx";
import type { Sample } from "./samples.ts";

const PROBLEMS: Record<ProblemCode, string> = {
  "not-in-tools": "No tool returned this",
  "wrong-car": "True, but for another car",
  "customer-number": "The customer's number, not the retailer's",
  "unknown-vehicle": "No tool returned this car",
  "unknown-quote": "Not a real quote",
  "terms-mismatch": "Payment and terms don't match",
  "incomplete-payment": "Loan terms are missing",
  "undisclosed-assumption": "The agent picked this rate",
  "wrong-comparison": "Comparison is backwards or wrong",
  "no-policy-tool": "No tool covers this promise",
};
const heading = (f: Finding) => (f.code ? PROBLEMS[f.code] : f.status === "grounded" ? "Checks out" : "Not checked");
const firstOf = (findings: Finding[]) => findings.find((f) => f.status === "failed") ?? findings[0] ?? null;

export function Workbench({ samples }: { samples: Sample[] }) {
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<string | null>(null);
  const [selectedStart, setSelectedStart] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const evidence = useRef<HTMLElement>(null);

  // On a phone the explanation sits below the answer, so bring it into view after a tap.
  useEffect(() => {
    if (selectedStart !== null) evidence.current?.firstElementChild?.scrollIntoView({ block: "nearest" });
  }, [selectedStart]);

  const original = samples[index]!.transcript;
  const answer = draft ?? original.answer;
  const transcript = useMemo<Transcript>(() => ({ ...original, answer }), [original, answer]);
  const { findings } = useMemo(() => checkTranscript(transcript), [transcript]);
  const selected = findings.find((f) => f.start === selectedStart) ?? firstOf(findings);
  const count = (status: Finding["status"]) => findings.filter((f) => f.status === status).length;
  const failed = count("failed");

  function pick(next: number) {
    setIndex(next);
    setDraft(null);
    setSelectedStart(null);
    setEditing(false);
  }

  return (
    <div className="workbench">
      <nav className="samples" aria-label="Sample answers">
        {samples.map((sample, i) => (
          <button key={sample.title} type="button" aria-pressed={i === index} onClick={() => pick(i)}>
            {sample.title}
          </button>
        ))}
      </nav>

      <div className="conversation">
        <p className="customer">{original.userMessages.at(-1)}</p>
        <div className="reply">
          {editing ? (
            <textarea aria-label="The agent's answer" value={answer} rows={9} autoFocus onChange={(event) => setDraft(event.target.value)} />
          ) : (
            <Answer text={answer} findings={findings} selected={selected} onSelect={(f) => setSelectedStart(f.start)} />
          )}
          <div className="reply-actions">
            <button type="button" onClick={() => setEditing(!editing)}>
              {editing ? "Show the highlights" : "Edit this answer"}
            </button>
            {draft !== null && draft !== original.answer && (
              <button type="button" onClick={() => setDraft(null)}>
                Undo my changes
              </button>
            )}
          </div>
        </div>
        <div className={failed ? "verdict verdict-failed" : "verdict"} role="status">
          <strong>{failed ? `${failed} ${failed === 1 ? "problem" : "problems"} found` : findings.length ? "Every claim it checked holds up" : "Nothing to check"}</strong>
          <span>
            {count("grounded")} backed by a tool or the customer
            {count("unchecked") > 0 && `, ${count("unchecked")} not checked`}
          </span>
        </div>
        <details className="tool-calls">
          <summary>See what the tools returned</summary>
          {original.toolCalls.map((call, i) => (
            <pre key={i} tabIndex={0}>
              {call.name}({JSON.stringify(call.input)}){"\n"}
              {JSON.stringify(call.result, null, 2)}
            </pre>
          ))}
        </details>
      </div>

      <aside ref={evidence} className="evidence" aria-live="polite" aria-label="About the selected claim">
        {selected ? <Evidence transcript={transcript} finding={selected} /> : <p>Add a price or a payment to the answer to see it checked.</p>}
      </aside>
    </div>
  );
}

function Evidence({ transcript, finding }: { transcript: Transcript; finding: Finding }) {
  const evidence = useMemo(() => collectEvidence(transcript), [transcript]);
  const vehicleId = finding.vehicleId;
  const vehicle = vehicleId ? evidence.vehicles.get(vehicleId)?.value : undefined;
  // With several quotes for one car, show the one that backs the claim. If none does, don't guess.
  const relevant = <T extends { vehicle: { id: string } }>(quotes: { value: T; toolCall: number }[]) => {
    const own = quotes.filter((q) => q.value.vehicle.id === vehicleId);
    return (own.length === 1 ? own[0] : own.find((q) => q.toolCall === finding.toolCall))?.value;
  };
  const payment = relevant(evidence.payments);
  const delivery = relevant(evidence.deliveries);
  const quote = payment ?? delivery;

  return (
    <>
      <div className={`finding finding-${finding.status}`}>
        <h2>{heading(finding)}</h2>
        <p className="finding-text">{finding.text.replaceAll("**", "")}</p>
        <p>{finding.reason}</p>
      </div>
      {vehicle && <Sticker vehicle={vehicle} payment={payment} delivery={delivery} highlight={finding.field} />}
      {quote && (
        <a className="quote-link" href={`/q/${quote.quoteId}`}>
          Open the signed quote
        </a>
      )}
    </>
  );
}

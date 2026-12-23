import type { ReactNode } from "react";
import type { Finding } from "../src/grounding/types.ts";

interface Props {
  text: string;
  findings: Finding[];
  selected: Finding | null;
  onSelect: (finding: Finding) => void;
}

const STATUS_WORDS = { grounded: "Checks out", failed: "Problem", unchecked: "Not checked" };

/** Shows an answer with its simple Markdown applied and every finding as a button in place. */
export function Answer({ text, findings, selected, onSelect }: Props) {
  function inline(start: number, end: number): ReactNode[] {
    const nodes: ReactNode[] = [];
    let bold = false;
    let i = start;
    while (i < end) {
      if (text.startsWith("**", i)) {
        bold = !bold;
        i += 2;
        continue;
      }
      const from = i;
      const finding = findings.find((f) => f.start <= from && from < f.end);
      const stop = Math.min(finding?.end ?? end, end);
      while (i < stop && !text.startsWith("**", i) && (finding || !findings.some((f) => f.start === i && i > from))) i++;
      const words = text.slice(from, i);
      const content = bold ? <strong>{words}</strong> : words;
      nodes.push(
        finding ? (
          <button
            key={from}
            type="button"
            className={`claim claim-${finding.status}`}
            aria-pressed={finding === selected}
            aria-label={`${words}. ${STATUS_WORDS[finding.status]}: ${finding.reason}`}
            onClick={() => onSelect(finding)}
          >
            {content}
          </button>
        ) : (
          <span key={from}>{content}</span>
        ),
      );
    }
    return nodes;
  }

  const blocks: ReactNode[] = [];
  let offset = 0;
  const lines = text.split("\n").map((line) => {
    const start = offset;
    offset += line.length + 1;
    return { line, start };
  });

  for (let i = 0; i < lines.length; i++) {
    const { line, start } = lines[i]!;
    if (!line.trim()) continue;
    if (line.trimStart().startsWith("|")) {
      const rows: ReactNode[] = [];
      let isHeader = true;
      for (; i < lines.length && lines[i]!.line.trimStart().startsWith("|"); i++) {
        const row = lines[i]!;
        if (/^[\s|:-]+$/.test(row.line)) continue;
        const cells: ReactNode[] = [];
        for (const match of row.line.matchAll(/\|([^|]+)(?=\|)/g)) {
          const from = row.start + match.index + 1;
          const Cell = isHeader ? "th" : "td";
          cells.push(<Cell key={from}>{inline(from, from + match[1]!.length)}</Cell>);
        }
        rows.push(<tr key={row.start}>{cells}</tr>);
        isHeader = false;
      }
      i--;
      blocks.push(
        <div key={start} className="table-scroll">
          <table>
            <tbody>{rows}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    const prefix = /^\s*(?:#{1,6}\s+|[-*]\s+)/.exec(line)?.[0] ?? "";
    const kind = prefix.includes("#") ? "answer-heading" : prefix ? "answer-item" : undefined;
    blocks.push(
      <p key={start} className={kind}>
        {inline(start + prefix.length, start + line.length)}
      </p>,
    );
  }
  return <div className="answer">{blocks}</div>;
}

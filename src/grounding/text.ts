/** A sentence, a heading or a table cell. Offsets point into the original answer. */
export interface Segment {
  start: number;
  end: number;
  /** Same length as the original, with formatting and links blanked out. */
  text: string;
  /** Paragraph, list item or table this segment belongs to. */
  block: number;
  cell?: { row: number; column: number; header: string; rowLabel: string };
}

const blank = (match: string) => " ".repeat(match.length);

/** Hides links and formatting without moving anything, so offsets still match the answer. */
export function maskFormatting(answer: string): string {
  return answer
    .replace(/https?:\/\/[^\s)\]>|]+/g, blank)
    .replace(/\bQ[\w-]{20,}\.[\w-]+/g, blank)
    .replace(/<br\s*\/?>/gi, blank)
    .replace(/[*_`\\\u00a0]/g, " ");
}

const SENTENCE_END = /(?<!\b(?:approx|vs|mo|est|no|incl|e\.g|i\.e))[.!?]+(?=[\s)"”]|$)|;\s/gi;

export function splitSegments(masked: string): Segment[] {
  const segments: Segment[] = [];
  const lines: { start: number; text: string }[] = [];
  let offset = 0;
  for (const text of masked.split("\n")) {
    lines.push({ start: offset, text });
    offset += text.length + 1;
  }

  const isRow = (i: number) => lines[i]?.text.includes("|") ?? false;
  const isDivider = (i: number) => isRow(i) && /^[\s|:-]+$/.test(lines[i]!.text) && lines[i]!.text.includes("-");

  let block = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (isRow(i) && isDivider(i + 1)) {
      block++;
      const header = splitCells(line);
      let row = 0;
      for (const cell of header) segments.push({ ...cell, block, cell: { row, column: cell.column, header: "", rowLabel: "" } });
      for (i += 2; isRow(i); i++) {
        row++;
        const cells = splitCells(lines[i]!);
        for (const cell of cells) {
          segments.push({
            ...cell, block,
            cell: { row, column: cell.column, header: header[cell.column]?.text.trim() ?? "", rowLabel: cell.column === 0 ? "" : (cells[0]?.text.trim() ?? "") },
          });
        }
      }
      i--;
      continue;
    }

    if (!line.text.trim()) continue;
    block++;
    // Leave out the bullet or number that starts a list item.
    const marker = /^\s*(?:[-•+]\s+|\d{1,2}[.)]\s+|#{1,6}\s+|>\s*)*/.exec(line.text)![0].length;
    let start = marker;
    for (const end of [...line.text.slice(marker).matchAll(SENTENCE_END)].map((m) => marker + m.index + m[0].length).concat(line.text.length)) {
      if (line.text.slice(start, end).trim()) {
        segments.push({ start: line.start + start, end: line.start + end, text: line.text.slice(start, end), block });
      }
      start = end;
    }
  }
  return segments;
}

function splitCells(line: { start: number; text: string }) {
  const cells: { start: number; end: number; text: string; column: number }[] = [];
  let start = line.text.trimStart().startsWith("|") ? line.text.indexOf("|") + 1 : 0;
  while (start < line.text.length) {
    const bar = line.text.indexOf("|", start);
    const end = bar === -1 ? line.text.length : bar;
    if (bar !== -1 || line.text.slice(start).trim()) {
      cells.push({ start: line.start + start, end: line.start + end, text: line.text.slice(start, end), column: cells.length });
    }
    start = end + 1;
  }
  return cells;
}

export interface NumberToken {
  start: number;
  end: number;
  value: number;
  /** The size of the last digit that was actually stated: 41,000 has 1000 and $18.9k has 100. */
  precision: number;
  /** Written as "41k" or "41 thousand", which reads as rounded. */
  shortened: boolean;
  inWords: boolean;
  /** "41 grand" is always money. */
  isMoney: boolean;
}

const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const SCALES: Record<string, number> = { thousand: 1000, grand: 1000 };

function trailingZeros(value: number): number {
  if (!Number.isInteger(value) || value === 0) return 1;
  let precision = 1;
  while (value % (precision * 10) === 0) precision *= 10;
  return precision;
}

const DIGITS = /(?<![A-Za-z0-9]|[A-Za-z]-|\d[.,])(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(\s?[kK](?![A-Za-z])|\s+(?:thousand|grand)\b)?(?!(?:st|nd|rd|th)\b|\d)/g;

function digitTokens(text: string): NumberToken[] {
  return [...text.matchAll(DIGITS)].map((match) => {
    const base = Number(match[1]!.replaceAll(",", ""));
    const decimals = match[1]!.split(".")[1]?.length ?? 0;
    const suffix = match[2]?.trim().toLowerCase();
    const value = suffix ? Math.round(base * 1000 * 100) / 100 : base;
    const smallest = 10 ** -decimals;
    return {
      start: match.index,
      end: match.index + match[0].length,
      value,
      precision: suffix ? 1000 * smallest : decimals ? smallest : trailingZeros(value),
      shortened: Boolean(suffix),
      inWords: false,
      isMoney: suffix === "grand",
    };
  });
}

/** Reads numbers such as "forty-one thousand two hundred" and "six point nine". */
function wordTokens(text: string): NumberToken[] {
  const words = [...text.matchAll(/[A-Za-z]+/g)].map((m) => ({ word: m[0].toLowerCase(), start: m.index, end: m.index + m[0].length }));
  const joined = (i: number) => i > 0 && /^[\s-]+$/.test(text.slice(words[i - 1]!.end, words[i]!.start));
  const tokens: NumberToken[] = [];

  for (let i = 0; i < words.length; i++) {
    let total = 0;
    let group = 0;
    let last = -1; // size of the last word used, to reject runs such as "eighteen ninety"
    let j = i;
    let isMoney = false;
    for (; j < words.length && (j === i || joined(j)); j++) {
      const { word } = words[j]!;
      const one = ONES.indexOf(word);
      const ten = TENS.indexOf(word);
      if (one >= 0 && (last === -1 || last >= 100 || (last === 10 && one > 0 && one < 10))) {
        group += one;
        last = 1;
      } else if (ten >= 0 && (last === -1 || last >= 100)) {
        group += (ten + 2) * 10;
        last = 10;
      } else if (word === "hundred" && group > 0 && group < 100) {
        group *= 100;
        last = 100;
      } else if (SCALES[word] && group > 0 && total === 0) {
        total = group * SCALES[word];
        group = 0;
        last = 1000;
        isMoney ||= word === "grand";
      } else if (word === "a" && j === i && /^(hundred|thousand|grand)$/.test(words[j + 1]?.word ?? "")) {
        group = 1;
      } else if (!(word === "and" && last >= 100 && joined(j + 1) && isNumberWord(words[j + 1]?.word))) {
        break;
      }
    }
    if (j === i) continue;

    let value = total + group;
    let precision = trailingZeros(value);
    // "six point nine"
    if (words[j]?.word === "point" && joined(j)) {
      let decimals = "";
      let k = j + 1;
      for (; k < words.length && joined(k); k++) {
        const digit = ONES.indexOf(words[k]!.word);
        if (digit < 0 || digit > 9) break;
        decimals += digit;
      }
      if (decimals) {
        value = Number(`${value}.${decimals}`);
        precision = 10 ** -decimals.length;
        j = k;
      }
    }
    tokens.push({ start: words[i]!.start, end: words[j - 1]!.end, value, precision, shortened: false, inWords: true, isMoney });
    i = j - 1;
  }
  return tokens;
}

const isNumberWord = (word?: string) => word !== undefined && (ONES.includes(word) || TENS.includes(word));

export function findNumbers(text: string): NumberToken[] {
  const digits = digitTokens(text);
  const words = wordTokens(text).filter((w) => !digits.some((d) => w.start < d.end && d.start < w.end));
  return [...digits, ...words].sort((a, b) => a.start - b.start);
}

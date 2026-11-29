import { FormatConfig, InlineRun, NumberingStyle, PresetId } from "@/types/paper";

export interface FormatPreset {
  id: Exclude<PresetId, "custom">;
  name: string;
  description: string;
  marginsCm: FormatConfig["marginsCm"];
  fontSizePt: number;
  lineSpacing: FormatConfig["lineSpacing"];
  firstLineIndentCm: number;
}

export const FORMAT_PRESETS: FormatPreset[] = [
  {
    id: "standar-4433",
    name: "Standar Kampus (4-4-3-3)",
    description: "Kiri 4 cm, Atas 4 cm, Kanan 3 cm, Bawah 3 cm • 12pt • Spasi 1.5",
    marginsCm: { left: 4, top: 4, right: 3, bottom: 3 },
    fontSizePt: 12,
    lineSpacing: 1.5,
    firstLineIndentCm: 1.27,
  },
  {
    id: "skripsi-4333",
    name: "Pedoman Tugas Akhir (4-3-3-3)",
    description: "Kiri 4 cm, Atas 3 cm, Kanan 3 cm, Bawah 3 cm • 12pt • Spasi 1.5",
    marginsCm: { left: 4, top: 3, right: 3, bottom: 3 },
    fontSizePt: 12,
    lineSpacing: 1.5,
    firstLineIndentCm: 1.27,
  },
  {
    id: "seragam-3333",
    name: "Margin Seragam (3-3-3-3)",
    description: "Semua sisi 3 cm • 12pt • Spasi 1.5",
    marginsCm: { left: 3, top: 3, right: 3, bottom: 3 },
    fontSizePt: 12,
    lineSpacing: 1.5,
    firstLineIndentCm: 1.27,
  },
];

export const DEFAULT_FORMAT_CONFIG: FormatConfig = {
  presetId: "standar-4433",
  marginsCm: { left: 4, top: 4, right: 3, bottom: 3 },
  fontSizePt: 12,
  lineSpacing: 1.5,
  firstLineIndentCm: 1.27,
  numberingStyle: "alpha-numeric",
  pageNumberMode: "academic-standard",
  chapterNumberType: "roman",
};

/** 1 cm = 566.929133858 twips (1 inch = 1440 twips = 2.54 cm) */
export function cmToTwips(cm: number): number {
  return Math.round((cm / 2.54) * 1440);
}

/** 1 cm = 28.346456693 points (1 inch = 72 pt = 2.54 cm) */
export function cmToPt(cm: number): number {
  return Number(((cm / 2.54) * 72).toFixed(2));
}

/** Convert integer >= 1 to Roman numerals */
export function toRoman(num: number, lowercase = false): string {
  if (num <= 0) return String(num);
  const map: Array<[number, string]> = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let remaining = Math.floor(num);
  let out = "";
  for (const [value, symbol] of map) {
    while (remaining >= value) {
      out += symbol;
      remaining -= value;
    }
  }
  return lowercase ? out.toLowerCase() : out;
}

export function indexToAlpha(index: number, lowercase = false): string {
  let n = index + 1;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return lowercase ? result.toLowerCase() : result;
}

export function formatChapterLabel(
  chapterIndex: number,
  chapterNumberType: FormatConfig["chapterNumberType"]
): string {
  const numStr =
    chapterNumberType === "roman"
      ? toRoman(chapterIndex + 1, false)
      : String(chapterIndex + 1);
  return `BAB ${numStr}`;
}

export function formatSubSectionPrefix(
  style: NumberingStyle,
  chapterIndex: number,
  secIndex: number,
  subSecIndex?: number
): string {
  if (style === "decimal") {
    if (typeof subSecIndex === "number") {
      return `${chapterIndex + 1}.${secIndex + 1}.${subSecIndex + 1}`;
    }
    return `${chapterIndex + 1}.${secIndex + 1}`;
  }
  // alpha-numeric: A. -> 1. -> a.
  if (typeof subSecIndex === "number") {
    return `${subSecIndex + 1}.`;
  }
  return `${indexToAlpha(secIndex, false)}.`;
}

/**
 * Normalizes list levels array (clamped cleanly to 0..2).
 * Allows indenting any item (including the first item) freely just like Word/Google Docs.
 */
export function normalizeListLevels(
  itemCount: number,
  rawLevels?: number[]
): number[] {
  const out: number[] = [];
  for (let i = 0; i < itemCount; i++) {
    const raw = rawLevels?.[i] ?? 0;
    const clamped = Math.max(0, Math.min(2, Math.floor(raw)));
    out.push(clamped);
  }
  return out;
}

/**
 * Computes human-readable list marker per item across levels 0, 1, 2:
 * Ordered: 0 -> "1.", 1 -> "a.", 2 -> "i."
 * Unordered: 0 -> "•", 1 -> "◦", 2 -> "▪"
 */
export function computeListMarkers(
  ordered: boolean,
  itemCount: number,
  rawLevels?: number[]
): { levels: number[]; markers: string[] } {
  const levels = normalizeListLevels(itemCount, rawLevels);
  const counters = [0, 0, 0];
  const bullets = ["•", "◦", "▪"];
  const markers: string[] = [];

  for (let i = 0; i < itemCount; i++) {
    const lvl = levels[i];
    // Reset deeper level counters whenever returning to a shallower/equal level
    for (let d = lvl + 1; d <= 2; d++) {
      counters[d] = 0;
    }
    counters[lvl]++;

    if (!ordered) {
      markers.push(bullets[lvl] || "•");
    } else if (lvl === 0) {
      markers.push(`${counters[0]}.`);
    } else if (lvl === 1) {
      markers.push(`${indexToAlpha(counters[1] - 1, true)}.`);
    } else {
      markers.push(`${toRoman(counters[2], true)}.`);
    }
  }

  return { levels, markers };
}

export interface NestedListNode {
  text: string;
  children: NestedListNode[];
}

export function buildNestedListTree(
  items: string[],
  rawLevels?: number[]
): NestedListNode[] {
  const levels = normalizeListLevels(items.length, rawLevels);
  const root: NestedListNode[] = [];
  let lastL0: NestedListNode | null = null;
  let lastL1: NestedListNode | null = null;

  for (let i = 0; i < items.length; i++) {
    const text = items[i];
    if (!text.trim()) continue;
    const lvl = levels[i];
    const node: NestedListNode = { text, children: [] };

    if (lvl === 0 || !lastL0) {
      root.push(node);
      lastL0 = node;
      lastL1 = null;
    } else if (lvl === 1) {
      lastL0.children.push(node);
      lastL1 = node;
    } else {
      (lastL1 || lastL0).children.push(node);
    }
  }

  return root;
}

/**
 * Strict CommonMark-inspired inline parser for ***bold-italic***, **bold**, *italic*, and \* escape.
 * Literal spaced asterisks like `a * b * c` or inner asterisks like `**a*b**` are preserved accurately.
 */
export function parseInlineRuns(input: string): InlineRun[] {
  if (!input) return [{ text: "" }];

  const runs: InlineRun[] = [];
  let plainBuf = "";
  let i = 0;

  const flushPlain = () => {
    if (plainBuf) {
      runs.push({ text: plainBuf });
      plainBuf = "";
    }
  };

  while (i < input.length) {
    // Handle escaped asterisk \*
    if (input[i] === "\\" && i + 1 < input.length && input[i + 1] === "*") {
      plainBuf += "*";
      i += 2;
      continue;
    }

    if (input[i] === "*") {
      // Count consecutive opening asterisks (max 3)
      let delimLen = 0;
      while (
        delimLen < 3 &&
        i + delimLen < input.length &&
        input[i + delimLen] === "*"
      ) {
        delimLen++;
      }

      // Opening delimiter cannot be followed by whitespace or end of string
      const afterOpen = input[i + delimLen];
      if (afterOpen && !/\s/.test(afterOpen)) {
        const delim = "*".repeat(delimLen);
        let searchFrom = i + delimLen;
        let foundClose = -1;

        while (searchFrom < input.length) {
          const pos = input.indexOf(delim, searchFrom);
          if (pos === -1) break;
          // Skip if escaped
          if (pos > 0 && input[pos - 1] === "\\") {
            searchFrom = pos + 1;
            continue;
          }
          // Closing delimiter cannot be preceded by whitespace
          if (pos > i + delimLen && !/\s/.test(input[pos - 1])) {
            // For single '*', avoid matching the first '*' of a '**' pair
            if (delimLen === 1 && input[pos + 1] === "*") {
              searchFrom = pos + 2;
              continue;
            }
            foundClose = pos;
            break;
          }
          searchFrom = pos + 1;
        }

        if (foundClose !== -1) {
          const innerContent = input
            .slice(i + delimLen, foundClose)
            .replace(/\\\*/g, "*");
          flushPlain();
          if (delimLen === 3) {
            runs.push({ text: innerContent, bold: true, italic: true });
          } else if (delimLen === 2) {
            runs.push({ text: innerContent, bold: true });
          } else {
            runs.push({ text: innerContent, italic: true });
          }
          i = foundClose + delimLen;
          continue;
        }
      }
    }

    plainBuf += input[i];
    i++;
  }

  flushPlain();
  return runs.length > 0 ? runs : [{ text: "" }];
}

export function sortBibliographyItems<T extends { text: string }>(
  items: T[],
  autoSortAlphabetical: boolean
): T[] {
  const nonEmpty = items.filter((i) => i.text.trim().length > 0);
  if (!autoSortAlphabetical) return nonEmpty;

  const isUrlLeading = (str: string) =>
    /^(?:https?:\/\/|www\.)/i.test(str.replace(/^\*+/, "").trim());

  return [...nonEmpty].sort((a, b) => {
    const aUrl = isUrlLeading(a.text);
    const bUrl = isUrlLeading(b.text);
    if (aUrl !== bUrl) return aUrl ? 1 : -1;

    const cleanA = a.text.replace(/^\*+/, "").trim();
    const cleanB = b.text.replace(/^\*+/, "").trim();
    return cleanA.localeCompare(cleanB, "id", { sensitivity: "base" });
  });
}

export function createId(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

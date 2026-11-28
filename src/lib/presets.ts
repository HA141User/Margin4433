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
 * Parses lightweight inline markdown (**bold**, *italic*, ***bold-italic***)
 * into styled runs shared across Preview, DOCX, and PDF engines.
 */
export function parseInlineRuns(input: string): InlineRun[] {
  if (!input) return [{ text: "" }];
  const runs: InlineRun[] = [];
  const regex = /(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIdx) {
      runs.push({ text: input.slice(lastIdx, match.index) });
    }
    const token = match[0];
    if (token.startsWith("***") && token.endsWith("***")) {
      runs.push({ text: token.slice(3, -3), bold: true, italic: true });
    } else if (token.startsWith("**") && token.endsWith("**")) {
      runs.push({ text: token.slice(2, -2), bold: true });
    } else if (token.startsWith("*") && token.endsWith("*")) {
      runs.push({ text: token.slice(1, -1), italic: true });
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < input.length) {
    runs.push({ text: input.slice(lastIdx) });
  }

  return runs.length > 0 ? runs : [{ text: input }];
}

export function createId(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

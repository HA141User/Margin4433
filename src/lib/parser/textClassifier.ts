import {
  DEFAULT_FORMAT_CONFIG,
  createId,
  normalizeListLevels,
  parseInlineRuns,
} from "@/lib/presets";
import {
  AuthorInfo,
  ChapterNode,
  ContentBlock,
  FormatConfig,
  PaperDocument,
  ParseReport,
  SubSectionNode,
} from "@/types/paper";

export interface RawInputBlock {
  kind:
    | "heading1"
    | "heading2"
    | "heading3"
    | "paragraph"
    | "list"
    | "table"
    | "image";
  text?: string;
  indentLevel?: number;
  ordered?: boolean;
  items?: string[];
  levels?: number[];
  headers?: string[];
  rows?: string[][];
  hasHeader?: boolean;
  dataUrl?: string;
  caption?: string;
}

function cleanLine(str: string): string {
  return str
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\t+/g, " ")
    .replace(/[ \u00A0]{2,}/g, " ")
    .trim();
}

/**
 * Unwraps outer markdown emphasis (*...*, **...**, ***...***) ONLY when the entire line
 * is a single emphasis span, never breaking multi-span lines like `*a* dan *b*` or bullets `* item`.
 */
export function stripOuterMarkdownEmphasis(str: string): string {
  let current = cleanLine(str);
  for (let pass = 0; pass < 2; pass++) {
    if (!current.startsWith("*")) break;
    const runs = parseInlineRuns(current);
    if (runs.length === 1 && (runs[0].bold || runs[0].italic)) {
      current = cleanLine(runs[0].text);
    } else {
      break;
    }
  }
  return current;
}

/**
 * Strips all markdown emphasis markers while preserving literal spaced asterisks.
 */
export function stripAllMarkdownEmphasis(str: string): string {
  const cleaned = cleanLine(str);
  if (!cleaned) return "";
  return cleanLine(
    parseInlineRuns(cleaned)
      .map((r) => r.text)
      .join("")
  );
}

/**
 * Conservative PUEBI punctuation & spacing normalizer for Indonesian academic prose.
 * Protects URLs, emails, decimals, file extensions, and academic degrees/abbreviations (e.g. S.Kom., Ph.D., M.Si.).
 */
export function normalizeAcademicPunctuation(input: string): string {
  const base = cleanLine(input);
  if (!base) return "";

  const protectedSpans: string[] = [];
  const masked = base.replace(
    /https?:\/\/\S+|www\.\S+|\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b/gi,
    (match) => {
      const token = `\uE000${protectedSpans.length}\uE001`;
      protectedSpans.push(match);
      return token;
    }
  );

  let out = masked
    // Tighten inner spaces inside parentheses: "( 202401002 )" -> "(202401002)"
    .replace(/\(\s+([^()]+?)\s*\)/g, "($1)")
    .replace(/\(\s*([^()]+?)\s+\)/g, "($1)")
    // Remove stray space before comma, semicolon, question, exclamation
    .replace(/([A-Za-z0-9)\]"”*])\s+([,;?!])/g, "$1$2")
    // Remove stray space before colon after words/closing brackets (leaves ratios like "1 : 2" untouched)
    .replace(/([A-Za-z]{2,}|[)\]"”*])\s+:(?=\s|$)/g, "$1:")
    // Remove stray space before sentence period (leaves ellipsis "..." untouched)
    .replace(/([A-Za-z]{2,}|[)\]"”])\s+\.(?!\.)/g, "$1.")
    // Insert missing space after period between a >=2-letter lowercase word and an Uppercase sentence start
    // (Safely ignores degrees/initials like S.Kom., M.Si., Ph.D., Next.js, 3.14, e.g.)
    .replace(/(?<![A-Za-z0-9/\\@_-])([a-z]{2,})\.([A-Z][A-Za-z])/g, "$1. $2")
    // Insert missing space after closing paren + period or ?/! followed by Uppercase sentence start
    .replace(/(\))\.([A-Z][A-Za-z])/g, "$1. $2")
    .replace(/([?!])([A-Z][A-Za-z])/g, "$1 $2")
    // Insert missing space after comma between letters/closing paren (leaves numeric decimals like 1,5 untouched)
    .replace(/([A-Za-z)\]"”]),([A-Za-z])/g, "$1, $2");

  out = out.replace(/\uE000(\d+)\uE001/g, (_, idx) => protectedSpans[Number(idx)] || "");
  return cleanLine(out);
}

const ID_MINOR_TITLE_WORDS = new Set([
  "di",
  "ke",
  "dari",
  "dan",
  "atau",
  "serta",
  "yang",
  "untuk",
  "guna",
  "pada",
  "dalam",
  "dengan",
  "oleh",
  "sebagai",
  "terhadap",
  "bagi",
  "tentang",
  "antara",
  "melalui",
  "secara",
  "atas",
  "per",
]);

const UNAMBIGUOUS_ACRONYMS = new Set([
  "AI",
  "IOT",
  "ICT",
  "UMKM",
  "BUMN",
  "BUMD",
  "SDM",
  "KKN",
  "PKL",
  "PUEBI",
  "KBBI",
  "NKRI",
  "UNESCO",
  "ASEAN",
  "APBN",
  "APBD",
  "BPJS",
  "NPWP",
  "HTML",
  "CSS",
  "SQL",
  "JSON",
  "REST",
  "HTTP",
  "HTTPS",
  "PDF",
  "DOCX",
]);

const ALLCAPS_PRESERVE_ACRONYMS = new Set([
  ...UNAMBIGUOUS_ACRONYMS,
  "TI",
  "IT",
  "UI",
  "UX",
  "API",
  "URL",
  "RI",
  "UU",
  "UUD",
  "PBB",
  "WHO",
  "SMA",
  "SMK",
  "SMP",
  "SD",
  "PT",
  "CV",
  "TNI",
  "KTP",
  "GPS",
  "LAN",
  "WAN",
  "CPU",
  "GPU",
  "RAM",
  "ROM",
]);

/**
 * Converts academic sub-section headings to clean Indonesian Title Case while preserving
 * intentional mixed-case/uppercase identifiers (e.g. AI, MySQL, Next.js, iOS, COVID-19).
 */
export function toAcademicTitleCase(rawTitle: string): string {
  const cleaned = normalizeAcademicPunctuation(stripAllMarkdownEmphasis(rawTitle));
  if (!cleaned) return "";

  const lettersOnly = cleaned.replace(/[^A-Za-z\u00C0-\u024F]/g, "");
  const isAllCapsInput =
    lettersOnly.length > 3 && lettersOnly === lettersOnly.toUpperCase();

  const tokens = cleaned.split(" ");
  let forceCapitalizeNext = true;

  const formatted = tokens.map((token, idx) => {
    const isFirst = idx === 0 || forceCapitalizeNext;
    forceCapitalizeNext = /[:–—.?!]$/.test(token);

    const match = /^([^A-Za-z0-9\u00C0-\u024F]*)([A-Za-z0-9\u00C0-\u024F./+\-]+)([^A-Za-z0-9\u00C0-\u024F]*)$/.exec(
      token
    );
    if (!match) return token;

    const [, leadPunct, core, trailPunct] = match;
    const lowerCore = core.toLowerCase();
    const upperCore = core.toUpperCase();

    // Minor Indonesian prepositions/conjunctions in middle of title -> lowercase
    if (!isFirst && ID_MINOR_TITLE_WORDS.has(lowerCore)) {
      return `${leadPunct}${lowerCore}${trailPunct}`;
    }

    // Special mixed-case acronym IoT
    if (upperCore === "IOT") {
      return `${leadPunct}IoT${trailPunct}`;
    }

    // Preserve Roman numerals when input was all-caps (e.g. ABAD XXI, BAB II)
    if (
      isAllCapsInput &&
      /^(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII|XIX|XX|XXI)$/.test(core)
    ) {
      return `${leadPunct}${core}${trailPunct}`;
    }

    if (isAllCapsInput && ALLCAPS_PRESERVE_ACRONYMS.has(upperCore)) {
      return `${leadPunct}${upperCore}${trailPunct}`;
    }

    if (!isAllCapsInput && UNAMBIGUOUS_ACRONYMS.has(upperCore)) {
      return `${leadPunct}${upperCore}${trailPunct}`;
    }

    // If input wasn't shouting ALL CAPS and token already contains intentional uppercase (e.g. AI, MySQL, Next.js, iOS), preserve it
    if (!isAllCapsInput && /[A-Z]/.test(core)) {
      return `${leadPunct}${core}${trailPunct}`;
    }

    // Capitalize hyphenated segments cleanly (e.g. "masing-masing" -> "Masing-Masing", "e-learning" -> "e-Learning")
    const capCore = lowerCore
      .split("-")
      .map((seg, sIdx) => {
        if (!seg) return seg;
        if (sIdx === 0 && seg === "e" && lowerCore.length > 2) return "e";
        if (sIdx > 0 && (seg === "nya" || ID_MINOR_TITLE_WORDS.has(seg))) {
          return seg;
        }
        return seg.charAt(0).toUpperCase() + seg.slice(1);
      })
      .join("-");

    return `${leadPunct}${capCore}${trailPunct}`;
  });

  return formatted.join(" ");
}

const NAME_PARTICLES = new Set(["bin", "binti", "ibn", "van", "von", "de", "al"]);

/**
 * Normalizes person names on Cover (strips emphasis, capitalizes lowercase names like "siti aminah" -> "Siti Aminah",
 * while preserving academic degrees like "Dr.", "S.Kom.", "M.Si.", "S.I.").
 */
export function normalizePersonName(rawName: string): string {
  const cleaned = cleanLine(stripAllMarkdownEmphasis(rawName));
  if (!cleaned) return "";

  const [namePart, ...degreeParts] = cleaned.split(",");
  const lettersOnly = namePart.replace(/[^A-Za-z]/g, "");
  const isAllCaps =
    lettersOnly.length > 3 && lettersOnly === lettersOnly.toUpperCase();

  const normName = cleanLine(namePart)
    .split(" ")
    .map((word, idx) => {
      if (!word) return word;
      // Preserve dotted initials/titles like Dr., Ir., S.I., H., Hj., M.
      if (word.includes(".")) {
        if (/^[a-z]\.$/i.test(word)) return word.toUpperCase();
        if (!isAllCaps && /[A-Z]/.test(word)) return word;
      }
      const lower = word.toLowerCase();
      if (idx > 0 && NAME_PARTICLES.has(lower)) return lower;
      if (!isAllCaps && /[A-Z]/.test(word)) return word;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");

  if (degreeParts.length === 0) return normName;
  const degrees = degreeParts.map((d) => cleanLine(d)).filter(Boolean).join(", ");
  return degrees ? `${normName}, ${degrees}` : normName;
}

function capitalizeListItemStart(itemText: string): string {
  const norm = normalizeAcademicPunctuation(itemText);
  if (!norm) return "";
  if (/^(?:https?:\/\/|www\.)/i.test(norm)) return norm;
  // Only auto-capitalize when the first word is >=2 all-lowercase letters (leaves iOS, macOS, e-Commerce, pH untouched)
  if (/^[a-z]{2,}(?=\s|[,.;:?!)]|$)/.test(norm)) {
    return norm.charAt(0).toUpperCase() + norm.slice(1);
  }
  return norm;
}

const ID_MONTH_MAP: Record<string, string> = {
  januari: "Januari",
  februari: "Februari",
  maret: "Maret",
  april: "April",
  mei: "Mei",
  juni: "Juni",
  juli: "Juli",
  agustus: "Agustus",
  september: "September",
  oktober: "Oktober",
  november: "November",
  desember: "Desember",
};

export function formatSignatureCityDate(city: string, year: string): string {
  const cleanCity = toAcademicTitleCase(city.trim());
  const cleanYear = year.trim();
  if (cleanCity && cleanYear) return `${cleanCity}, ${cleanYear}`;
  return cleanCity || cleanYear;
}

/**
 * Conservative normalizer for Bibliography entries (AUD-08):
 * - Fixes punctuation spacing & capitalizes Indonesian month names outside URLs
 * - Wraps bare APA year after author initials (`Setiawan, A. 2023.` -> `Setiawan, A. (2023).`)
 * - Capitalizes lowercase `kota: penerbit.` at the end of book references
 * - Capitalizes completely lowercase APA citations (`wijaya, r., & lestari, d. (2024). ...`)
 * - Flags raw URL-only entries without altering valid mixed-case citations
 */
export function normalizeBibliographyEntry(raw: string): {
  text: string;
  isRawUrlOnly: boolean;
} {
  const strippedPrefix = cleanLine(raw)
    .replace(/^(?:\[\d+\]|\d+[.)]|[-•▪◦])\s*/, "")
    .trim();
  if (!strippedPrefix) {
    return { text: "", isRawUrlOnly: false };
  }

  const base = normalizeAcademicPunctuation(stripOuterMarkdownEmphasis(strippedPrefix));
  const isRawUrlOnly = /^(?:https?:\/\/|www\.)/i.test(base);

  const urlSpans: string[] = [];
  let masked = base.replace(/https?:\/\/\S+|www\.\S+/gi, (m) => {
    const tok = `\uE000${urlSpans.length}\uE001`;
    urlSpans.push(m);
    return tok;
  });

  // 1. Capitalize Indonesian month names in access/publication dates (outside URLs)
  masked = masked.replace(
    /\b(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\b/gi,
    (m) => ID_MONTH_MAP[m.toLowerCase()] || m
  );

  // 2. Parenthesize bare year after author surname + initials: "Setiawan, A. 2023. " -> "Setiawan, A. (2023). "
  masked = masked.replace(
    /^([A-Za-z\u00C0-\u024F'’-]+,\s*(?:[A-Za-z]\.\s*)+(?:(?:,\s*)?(?:&|dan|and)\s*[A-Za-z\u00C0-\u024F'’-]+,\s*(?:[A-Za-z]\.\s*)+)*)\s*((?:19|20)\d{2}[a-z]?)\.\s+/,
    "$1 ($2). "
  );

  // 3. Capitalize lowercase trailing `city: publisher.` in book citations
  masked = masked.replace(
    /\.\s+([a-z][a-z\s]{2,25}):\s+([a-z][a-z0-9\s.&'-]{2,60}?)\.?$/,
    (_, city: string, pub: string) =>
      `. ${toAcademicTitleCase(city)}: ${toAcademicTitleCase(pub.replace(/\.+$/, ""))}.`
  );

  // 4. Normalize all-lowercase APA entries: `wijaya, r., & lestari, d. (2024). etika ...`
  const apaMatch = /^([^()]+?)\s*\(((?:19|20)\d{2}[a-z]?)\)\.\s*(.+)$/.exec(
    masked
  );
  if (apaMatch) {
    let authorPart = apaMatch[1];
    const yearPart = apaMatch[2];
    let restPart = apaMatch[3];
    if (!/[A-Z]/.test(authorPart)) {
      authorPart = authorPart
        .replace(/\b([a-z])\./g, (_, ch: string) => `${ch.toUpperCase()}.`)
        .replace(/\b([a-z]{2,})\b/g, (word: string) => {
          if (word === "dan" || word === "and" || word === "et" || word === "al") {
            return word;
          }
          return word.charAt(0).toUpperCase() + word.slice(1);
        });
    }

    const restWithoutTokens = restPart.replace(/\uE000\d+\uE001/g, "");
    if (restWithoutTokens.trim() && !/[A-Z]/.test(restWithoutTokens)) {
      const trailingDot = restPart.trim().endsWith(".");
      const coreRest = restPart.trim().replace(/\.$/, "");
      const segments = coreRest.split(/\.\s+/);
      const formattedSegments = segments.map((seg) => {
        const journalMatch = /^([a-z][a-z\s&'-]+),\s*(\d+.*)$/.exec(seg);
        if (journalMatch) {
          return `${toAcademicTitleCase(journalMatch[1])}, ${journalMatch[2]}`;
        }
        return toAcademicTitleCase(seg);
      });
      restPart = `${formattedSegments.join(". ")}${trailingDot ? "." : ""}`;
    }

    masked = `${cleanLine(authorPart)} (${yearPart}). ${restPart}`;
  }

  const restored = masked.replace(
    /\uE000(\d+)\uE001/g,
    (_, idx) => urlSpans[Number(idx)] || ""
  );
  return { text: cleanLine(restored), isRawUrlOnly };
}

function countLeadingIndentLevel(rawLine: string): number {
  const match = /^([ \t]+)/.exec(rawLine);
  if (!match) return 0;
  const spaces = match[1].replace(/\t/g, "  ").length;
  if (spaces >= 4) return 2;
  if (spaces >= 2) return 1;
  return 0;
}

function stripTrailingDotsAndPageNum(line: string): boolean {
  return /\.{4,}\s*([ivxlcdm]+|\d+)\s*$/i.test(line);
}

const KATA_PENGANTAR_RE = /^(kata\s+pengantar|prakata)[\s:.\-]*$/i;
const DAFTAR_SKIP_RE = /^daftar\s+(isi|tabel|gambar|lampiran)[\s:.\-]*$/i;
const DAFTAR_PUSTAKA_RE =
  /^(daftar\s+pustaka|referensi|bibliografi|sumber\s+pustaka)[\s:.\-]*$/i;

const BAB_WITH_TITLE_RE = /^bab\s+([ivxlcdm]+|\d+)\s*[:.\-–—]?\s+(.+)$/i;
const BAB_ONLY_RE = /^bab\s+([ivxlcdm]+|\d+)[\s:.\-]*$/i;

const IMPLICIT_CHAPTER_RE =
  /^(pendahuluan|tinjauan\s+pustaka|landasan\s+teori|kajian\s+teori|kajian\s+pustaka|pembahasan|metode\s+penelitian|metodologi(\s+penelitian)?|penutup)[\s:.\-]*$/i;

const STANDALONE_KESIMPULAN_RE =
  /^(kesimpulan|simpulan)(\s+dan\s+saran)?[\s:.\-]*$/i;
const STANDALONE_SARAN_RE = /^saran[\s:.\-]*$/i;

const KNOWN_SUBSECTION_RE =
  /^(latar\s+belakang(\s+masalah)?|rumusan\s+masalah|identifikasi\s+masalah|batasan\s+masalah|tujuan(\s+penulisan|\s+penelitian|\s+makalah)?|manfaat(\s+penulisan|\s+penelitian|\s+makalah)?|kesimpulan|simpulan|saran)[\s:]*$/i;

type ManualMarkerMatch =
  | { markerType: "bullet"; body: string }
  | { markerType: "numeric"; num: number; body: string }
  | { markerType: "alpha"; alpha: string; body: string };

function matchManualListMarker(rawLine: string): ManualMarkerMatch | null {
  const line = cleanLine(rawLine);
  if (!line) return null;
  if (/^\d+\.\d+/.test(line)) return null;

  const unwrapped = stripOuterMarkdownEmphasis(line);
  if (
    KATA_PENGANTAR_RE.test(unwrapped) ||
    DAFTAR_SKIP_RE.test(unwrapped) ||
    DAFTAR_PUSTAKA_RE.test(unwrapped) ||
    BAB_WITH_TITLE_RE.test(unwrapped) ||
    BAB_ONLY_RE.test(unwrapped) ||
    IMPLICIT_CHAPTER_RE.test(unwrapped)
  ) {
    return null;
  }

  // Bullet markers: -, •, ▪, ◦, ‣, ⁃, or single * followed by whitespace (never **bold** or *italic*)
  const ulMatch = /^(?:[-•▪◦‣⁃]|\*(?!\*))\s+(.+)$/.exec(line);
  if (ulMatch) {
    return { markerType: "bullet", body: cleanLine(ulMatch[1]) };
  }

  // Numeric ordered markers: "1. ..." or "2) ..."
  const olMatch = /^(\d+)[.)]\s+(.+)$/.exec(line);
  if (olMatch) {
    return {
      markerType: "numeric",
      num: Number(olMatch[1]),
      body: cleanLine(olMatch[2]),
    };
  }

  // Lowercase alpha markers: "a. ..." or "b) ..." (uppercase A. is reserved for Sub-bab headings)
  const alphaMatch = /^([a-z])[.)]\s+(.+)$/.exec(line);
  if (alphaMatch) {
    return {
      markerType: "alpha",
      alpha: alphaMatch[1],
      body: cleanLine(alphaMatch[2]),
    };
  }

  return null;
}

/**
 * Groups consecutive manual list paragraphs (including mixed markers like `1.`, `2)`, `-` or `a.`, `b.`, `c.`
 * or `*`, `-`, `•` from both .docx and plain text) into clean unified RawInputBlock list nodes.
 * Preserves standalone numbered headings (e.g. `1. Latar Belakang`) and leaves Bibliography lines untouched.
 */
export function coalesceManualListParagraphs(
  inputBlocks: RawInputBlock[]
): RawInputBlock[] {
  const out: RawInputBlock[] = [];
  let inBibliography = false;
  let i = 0;

  while (i < inputBlocks.length) {
    const blk = inputBlocks[i];
    const unwrappedText = stripOuterMarkdownEmphasis(blk.text || "");

    if (unwrappedText && DAFTAR_PUSTAKA_RE.test(unwrappedText)) {
      inBibliography = true;
    }

    if (inBibliography) {
      out.push(blk);
      i++;
      continue;
    }

    // If a native list block (e.g. Word <ol>/<ul>) is immediately followed by manual list paragraphs, absorb them
    if (blk.kind === "list" && blk.items && blk.items.length > 0) {
      const items = [...blk.items];
      const levels = [...normalizeListLevels(items.length, blk.levels)];
      let j = i + 1;
      while (j < inputBlocks.length && inputBlocks[j].kind === "paragraph") {
        const nextUnwrapped = stripOuterMarkdownEmphasis(
          inputBlocks[j].text || ""
        );
        if (nextUnwrapped && DAFTAR_PUSTAKA_RE.test(nextUnwrapped)) break;
        const m = matchManualListMarker(inputBlocks[j].text || "");
        if (!m) break;
        items.push(m.body);
        levels.push(inputBlocks[j].indentLevel ?? 0);
        j++;
      }
      out.push({
        ...blk,
        items,
        levels: normalizeListLevels(items.length, levels),
      });
      i = j;
      continue;
    }

    if (blk.kind === "paragraph") {
      const first = matchManualListMarker(blk.text || "");
      if (first) {
        const entries: Array<{ match: ManualMarkerMatch; indent: number }> = [
          { match: first, indent: blk.indentLevel ?? 0 },
        ];
        let j = i + 1;
        while (j < inputBlocks.length && inputBlocks[j].kind === "paragraph") {
          const nextUnwrapped = stripOuterMarkdownEmphasis(
            inputBlocks[j].text || ""
          );
          if (nextUnwrapped && DAFTAR_PUSTAKA_RE.test(nextUnwrapped)) break;
          const m = matchManualListMarker(inputBlocks[j].text || "");
          if (!m) break;
          entries.push({ match: m, indent: inputBlocks[j].indentLevel ?? 0 });
          j++;
        }

        const ordered =
          first.markerType === "numeric" || first.markerType === "alpha";

        const levels = entries.map((entry, idx) => {
          if (
            first.markerType === "numeric" &&
            entry.match.markerType === "alpha"
          ) {
            const hasLaterNumeric = entries
              .slice(idx + 1)
              .some((e) => e.match.markerType === "numeric");
            if (entry.indent >= 1 || hasLaterNumeric) {
              return Math.max(1, entry.indent);
            }
          }
          return entry.indent;
        });

        const items = entries.map((e) => e.match.body);
        const startsAtFirstIndex =
          (first.markerType === "numeric" && first.num === 1) ||
          (first.markerType === "alpha" && first.alpha === "a");
        const looksLikeSentence =
          /[.?!"”)]$/.test(items[0]) || items[0].length > 55;

        if (
          first.markerType === "bullet" ||
          entries.length >= 2 ||
          (startsAtFirstIndex && looksLikeSentence)
        ) {
          out.push({
            kind: "list",
            ordered,
            items,
            levels: normalizeListLevels(items.length, levels),
          });
          i = j;
          continue;
        }
      }
    }

    out.push(blk);
    i++;
  }

  return out;
}

/**
 * Converts raw pasted plain text into normalized RawInputBlock[]
 */
export function rawTextToInputBlocks(rawText: string): RawInputBlock[] {
  const rawLines = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n");
  const blocks: RawInputBlock[] = [];

  for (const rawLine of rawLines) {
    const line = cleanLine(rawLine);
    if (!line) continue;

    const mdMatch = /^(#{1,3})\s+(.+)$/.exec(line);
    if (mdMatch) {
      const level = mdMatch[1].length;
      const text = cleanLine(mdMatch[2]);
      blocks.push({
        kind: level === 1 ? "heading1" : level === 2 ? "heading2" : "heading3",
        text,
      });
      continue;
    }

    blocks.push({
      kind: "paragraph",
      text: line,
      indentLevel: countLeadingIndentLevel(rawLine),
    });
  }

  return coalesceManualListParagraphs(blocks);
}

function isLikelyHeadingLine(text: string): boolean {
  if (!text || text.length > 110) return false;
  if (/[?!]\s*$/.test(text)) return false;
  if (/\.\s*$/.test(text) && !/\b(dkk|dll|dsb|pt|cv|tbk|no)\.\s*$/i.test(text)) {
    return false;
  }
  return true;
}

function defaultChapterTitle(babNumberToken: string, chapterIndex: number): string {
  const norm = babNumberToken.trim().toUpperCase();
  if (norm === "I" || norm === "1" || chapterIndex === 0) {
    return "PENDAHULUAN";
  }
  return "PEMBAHASAN";
}

type SubSectionOrigin = "alpha" | "decimal" | "numbered" | "plain";

function parseSubHeadingLevel1(
  block: RawInputBlock,
  allowSingleNumberedHeading: boolean
): { title: string; origin: SubSectionOrigin } | null {
  const text = stripOuterMarkdownEmphasis(block.text || "");
  if (!text) return null;

  // Decimal level 1: "1.1 Latar Belakang"
  const dec1 = /^\d+\.\d+(?!\.\d)\s*\.?\s+(.+)$/.exec(text);
  if (dec1 && isLikelyHeadingLine(dec1[1])) {
    return { title: toAcademicTitleCase(dec1[1]), origin: "decimal" };
  }

  // Alpha level 1: "A. Latar Belakang"
  const alpha1 = /^[A-Z]\.\s+(.+)$/.exec(text);
  if (alpha1 && isLikelyHeadingLine(alpha1[1])) {
    return { title: toAcademicTitleCase(alpha1[1]), origin: "alpha" };
  }

  // Numbered level 1 ("1. Latar Belakang") ONLY when chapter has not started an alpha/decimal subsection
  // or is already using single-number top-level subsections
  if (allowSingleNumberedHeading) {
    const num1 = /^\d+\.\s+(.+)$/.exec(text);
    if (num1 && isLikelyHeadingLine(num1[1])) {
      return { title: toAcademicTitleCase(num1[1]), origin: "numbered" };
    }
  }

  // Known academic sub-bab titles without prefix
  if (KNOWN_SUBSECTION_RE.test(text)) {
    return {
      title: toAcademicTitleCase(text.replace(/[\s:]+$/, "")),
      origin: "plain",
    };
  }

  if (block.kind === "heading2" && isLikelyHeadingLine(text)) {
    return {
      title: toAcademicTitleCase(
        text
          .replace(/^\d+\.\d+\.?\s+/, "")
          .replace(/^[A-Z]\.\s+/, "")
          .replace(/^\d+\.\s+/, "")
      ),
      origin: "plain",
    };
  }

  return null;
}

function parseSubHeadingLevel2(
  block: RawInputBlock,
  parentOrigin: SubSectionOrigin | null
): string | null {
  const text = stripOuterMarkdownEmphasis(block.text || "");
  if (!text) return null;

  // Decimal level 2: "1.1.1 Pengertian"
  const dec2 = /^\d+\.\d+\.\d+\.?\s+(.+)$/.exec(text);
  if (dec2 && isLikelyHeadingLine(dec2[1])) {
    return toAcademicTitleCase(dec2[1]);
  }

  // Classic level 2: "1. Pengertian Umum" inside an "A. ..." or plain subsection
  if (parentOrigin === "alpha" || parentOrigin === "plain") {
    const classic2 = /^\d+\.\s+(.+)$/.exec(text);
    if (classic2 && isLikelyHeadingLine(classic2[1])) {
      return toAcademicTitleCase(classic2[1]);
    }
  }

  if (block.kind === "heading3" && isLikelyHeadingLine(text)) {
    return toAcademicTitleCase(
      text
        .replace(/^\d+\.\d+\.\d+\.?\s+/, "")
        .replace(/^\d+\.\s+/, "")
    );
  }

  return null;
}

function parseAuthorLine(line: string): AuthorInfo | null {
  const stripped = stripAllMarkdownEmphasis(line);
  const cleaned = stripped.replace(/^(?:\d+[.)]|[-•*])\s*/, "").trim();
  if (!cleaned) return null;

  const parenMatch =
    /^(.+?)\s*\(\s*(?:nim\s*[:.\-]?\s*)?([A-Za-z0-9./\-]{5,20})\s*\)$/i.exec(
      cleaned
    );
  if (parenMatch) {
    return {
      id: createId("author"),
      name: normalizePersonName(parenMatch[1]),
      nim: cleanLine(parenMatch[2]),
    };
  }

  const sepMatch =
    /^([^0-9:\/\-]{3,60})\s*[:\/\-–]\s*(?:nim\s*[:.\-]?\s*)?(\d[A-Za-z0-9./\-]{4,19})$/i.exec(
      cleaned
    );
  if (
    sepMatch &&
    !/^(mata\s*kuliah|dosen|prodi|program|fakultas|tahun)/i.test(sepMatch[1])
  ) {
    return {
      id: createId("author"),
      name: normalizePersonName(sepMatch[1]),
      nim: cleanLine(sepMatch[2]),
    };
  }

  return null;
}

function toContentBlock(raw: RawInputBlock): ContentBlock | null {
  if (raw.kind === "list" && raw.items && raw.items.length > 0) {
    const normalizedItems = raw.items
      .map((item) => capitalizeListItemStart(item))
      .filter(Boolean);
    if (normalizedItems.length === 0) return null;
    return {
      id: createId("list"),
      type: "list",
      ordered: Boolean(raw.ordered),
      items: normalizedItems,
      levels: normalizeListLevels(normalizedItems.length, raw.levels),
    };
  }
  if (raw.kind === "table" && (raw.headers?.length || raw.rows?.length)) {
    return {
      id: createId("tbl"),
      type: "table",
      headers: (raw.headers || []).map(normalizeAcademicPunctuation),
      rows: (raw.rows || []).map((row) => row.map(normalizeAcademicPunctuation)),
      hasHeader: raw.hasHeader !== false,
      caption: raw.caption
        ? normalizeAcademicPunctuation(raw.caption)
        : undefined,
    };
  }
  if (raw.kind === "image" && raw.dataUrl) {
    return {
      id: createId("img"),
      type: "image",
      dataUrl: raw.dataUrl,
      caption: raw.caption
        ? normalizeAcademicPunctuation(raw.caption)
        : undefined,
      widthCm: 10,
    };
  }
  const text = normalizeAcademicPunctuation(raw.text || "");
  if (!text) return null;
  return {
    id: createId("p"),
    type: "paragraph",
    text,
    indent: true,
  };
}

/**
 * Rule-based deterministic classifier converting RawInputBlock[] into a full PaperDocument AST.
 */
export function classifyBlocksToPaper(
  rawBlocks: RawInputBlock[],
  baseFormatConfig: FormatConfig = DEFAULT_FORMAT_CONFIG
): { paper: PaperDocument; report: ParseReport } {
  const blocks = coalesceManualListParagraphs(rawBlocks);
  type ParserState =
    | "cover"
    | "kata-pengantar"
    | "skip-toc"
    | "chapter"
    | "bibliography";

  let state = "cover" as ParserState;
  let inCoverAuthorList = false;
  let pendingAuthorName: string | null = null;

  const detectedCoverFields = new Set<string>();
  const warnings: string[] = [];

  const cover: PaperDocument["cover"] = {
    paperTypeLabel: "MAKALAH",
    title: "",
    subtitle: "",
    courseName: "",
    lecturerName: "",
    authors: [],
    programStudy: "",
    faculty: "",
    university: "",
    city: "",
    year: new Date().getFullYear().toString(),
    logoDataUrl: null,
  };

  const kataPengantarBlocks: ContentBlock[] = [];
  let signatureCityDate = "";
  const chapters: ChapterNode[] = [];
  const bibliographyItems: Array<{ id: string; text: string }> = [];

  let currentChapter = null as ChapterNode | null;
  let currentSubSection = null as SubSectionNode | null;
  let currentSubSectionOrigin = null as SubSectionOrigin | null;
  let currentChildSubSection = null as SubSectionNode | null;

  const detectedNumberingVote = { decimal: 0, alpha: 0 };

  const startChapter = (rawTitle: string) => {
    const cleanedTitle =
      stripAllMarkdownEmphasis(rawTitle).toUpperCase() || "PENDAHULUAN";
    currentChapter = {
      id: createId("ch"),
      title: cleanedTitle,
      blocks: [],
      sections: [],
    };
    chapters.push(currentChapter);
    currentSubSection = null;
    currentSubSectionOrigin = null;
    currentChildSubSection = null;
    state = "chapter";
  };

  const startSubSection = (title: string, origin: SubSectionOrigin = "plain") => {
    if (!currentChapter) {
      startChapter("PENDAHULUAN");
    }
    currentSubSection = {
      id: createId("sec"),
      title,
      blocks: [],
      children: [],
    };
    currentSubSectionOrigin = origin;
    currentChapter!.sections.push(currentSubSection);
    currentChildSubSection = null;
  };

  const startChildSubSection = (title: string) => {
    if (!currentSubSection) {
      startSubSection(title, "plain");
      return;
    }
    currentChildSubSection = {
      id: createId("subsec"),
      title,
      blocks: [],
      children: [],
    };
    currentSubSection.children.push(currentChildSubSection);
  };

  const pushBodyBlock = (block: ContentBlock) => {
    if (currentChildSubSection) {
      currentChildSubSection.blocks.push(block);
    } else if (currentSubSection) {
      currentSubSection.blocks.push(block);
    } else if (currentChapter) {
      currentChapter.blocks.push(block);
    }
  };

  let idx = 0;
  while (idx < blocks.length) {
    const raw = blocks[idx];
    const rawTextLine = cleanLine(raw.text || "");
    const text = stripOuterMarkdownEmphasis(rawTextLine);

    if (text && stripTrailingDotsAndPageNum(text) && state !== "bibliography") {
      idx++;
      continue;
    }

    // 1. Top-level Structural Section Boundaries
    if (text && KATA_PENGANTAR_RE.test(text)) {
      state = "kata-pengantar";
      idx++;
      continue;
    }

    if (text && DAFTAR_SKIP_RE.test(text)) {
      state = "skip-toc";
      idx++;
      continue;
    }

    if (
      text &&
      DAFTAR_PUSTAKA_RE.test(text) &&
      !(state === "skip-toc" && chapters.length === 0)
    ) {
      state = "bibliography";
      idx++;
      continue;
    }

    if (text) {
      const babWithTitle = BAB_WITH_TITLE_RE.exec(text);
      if (babWithTitle && isLikelyHeadingLine(babWithTitle[2])) {
        startChapter(babWithTitle[2]);
        idx++;
        continue;
      }

      const babOnly = BAB_ONLY_RE.exec(text);
      if (babOnly) {
        let nextTitle = defaultChapterTitle(babOnly[1], chapters.length);
        const peek = blocks[idx + 1];
        const peekText = stripOuterMarkdownEmphasis(peek?.text || "");

        const isPeekSubHeadingOrBoundary =
          BAB_ONLY_RE.test(peekText) ||
          BAB_WITH_TITLE_RE.test(peekText) ||
          DAFTAR_PUSTAKA_RE.test(peekText) ||
          KATA_PENGANTAR_RE.test(peekText) ||
          KNOWN_SUBSECTION_RE.test(peekText) ||
          /^[A-Z]\.\s+/.test(peekText) ||
          /^\d+\.\d+/.test(peekText) ||
          /^\d+[.)]\s+/.test(peekText);

        if (
          peek &&
          peek.kind !== "list" &&
          peek.kind !== "table" &&
          peekText &&
          peekText.length < 90 &&
          isLikelyHeadingLine(peekText) &&
          !isPeekSubHeadingOrBoundary
        ) {
          nextTitle = peekText;
          idx += 2;
        } else {
          idx += 1;
        }
        startChapter(nextTitle);
        continue;
      }

      if (
        IMPLICIT_CHAPTER_RE.test(text) &&
        (raw.kind === "heading1" ||
          state === "cover" ||
          state === "kata-pengantar" ||
          state === "skip-toc" ||
          text === text.toUpperCase())
      ) {
        startChapter(text.replace(/[\s:.\-]+$/, ""));
        idx++;
        continue;
      }

      if (STANDALONE_KESIMPULAN_RE.test(text) && state === "chapter") {
        if (
          !currentChapter ||
          !/penutup|kesimpulan|simpulan/i.test(currentChapter.title)
        ) {
          startChapter("PENUTUP");
        }
        startSubSection("Kesimpulan", "plain");
        idx++;
        continue;
      }

      if (
        STANDALONE_SARAN_RE.test(text) &&
        state === "chapter" &&
        currentChapter &&
        /penutup|kesimpulan|simpulan/i.test(currentChapter.title)
      ) {
        startSubSection("Saran", "plain");
        idx++;
        continue;
      }
    }

    // 2. State-specific handling
    if (state === "skip-toc") {
      idx++;
      continue;
    }

    if (state === "cover") {
      if (raw.kind === "image" && raw.dataUrl && !cover.logoDataUrl) {
        cover.logoDataUrl = raw.dataUrl;
        detectedCoverFields.add("Logo");
        idx++;
        continue;
      }

      if (text.length > 200) {
        warnings.push(
          "Ditemukan paragraf panjang di bagian awal tanpa label 'BAB I'. Sistem otomatis memasukkannya ke BAB I PENDAHULUAN."
        );
        startChapter("PENDAHULUAN");
        startSubSection("Latar Belakang", "plain");
        const blk = toContentBlock(raw);
        if (blk) pushBodyBlock(blk);
        idx++;
        continue;
      }

      if (!text && raw.kind === "list" && raw.items) {
        for (const item of raw.items) {
          const parsed = parseAuthorLine(item);
          if (parsed) {
            cover.authors.push(parsed);
            detectedCoverFields.add("Penulis");
          } else if (inCoverAuthorList && item.length < 60) {
            cover.authors.push({
              id: createId("author"),
              name: normalizePersonName(item),
              nim: "",
            });
            detectedCoverFields.add("Penulis");
          }
        }
        idx++;
        continue;
      }

      if (!text) {
        idx++;
        continue;
      }

      if (/^(makalah|tugas\s+makalah|karya\s+tulis\s+ilmiah)$/i.test(text)) {
        cover.paperTypeLabel = text.toUpperCase();
        detectedCoverFields.add("Jenis Tugas");
        idx++;
        continue;
      }

      if (/^(diajukan|disusun)\s+untuk\b/i.test(text)) {
        cover.subtitle = text;
        const mkExtract = /mata\s+kuliah\s+(.+)$/i.exec(text);
        if (mkExtract && !cover.courseName) {
          cover.courseName = cleanLine(mkExtract[1].replace(/\.$/, ""));
          detectedCoverFields.add("Mata Kuliah");
        }
        idx++;
        continue;
      }

      const mkMatch = /^mata\s*kuliah\s*[:\-]\s*(.+)$/i.exec(text);
      if (mkMatch) {
        cover.courseName = normalizeAcademicPunctuation(
          stripAllMarkdownEmphasis(mkMatch[1])
        );
        detectedCoverFields.add("Mata Kuliah");
        inCoverAuthorList = false;
        idx++;
        continue;
      }

      const dosenMatch =
        /^dosen(\s+pengampu|\s+pembimbing)?\s*[:\-]\s*(.+)$/i.exec(text);
      if (dosenMatch) {
        cover.lecturerName = normalizeAcademicPunctuation(
          stripAllMarkdownEmphasis(dosenMatch[2])
        );
        detectedCoverFields.add("Dosen Pengampu");
        inCoverAuthorList = false;
        idx++;
        continue;
      }

      if (
        /^(disusun\s+oleh|oleh|penyusun|nama\s+kelompok|anggota(\s+kelompok)?)(\s*\d*)?\s*[:\-]?$/i.test(
          text
        )
      ) {
        inCoverAuthorList = true;
        idx++;
        continue;
      }

      const namaField = /^nama\s*[:\-]\s*(.+)$/i.exec(text);
      if (namaField) {
        pendingAuthorName = normalizePersonName(namaField[1]);
        inCoverAuthorList = true;
        idx++;
        continue;
      }

      const nimField = /^nim\s*[:\-]?\s*([A-Za-z0-9./\-]+)$/i.exec(text);
      if (nimField) {
        cover.authors.push({
          id: createId("author"),
          name: pendingAuthorName || "Mahasiswa",
          nim: cleanLine(nimField[1]),
        });
        pendingAuthorName = null;
        detectedCoverFields.add("Penulis");
        idx++;
        continue;
      }

      const authorParsed = parseAuthorLine(text);
      if (authorParsed) {
        cover.authors.push(authorParsed);
        detectedCoverFields.add("Penulis");
        idx++;
        continue;
      }

      if (/^(program\s+studi|prodi|jurusan)\b/i.test(text)) {
        cover.programStudy = text
          .replace(/^prodi\s*[:\-]?\s*/i, "PROGRAM STUDI ")
          .toUpperCase();
        detectedCoverFields.add("Program Studi");
        inCoverAuthorList = false;
        idx++;
        continue;
      }

      if (/^fakultas\b/i.test(text)) {
        cover.faculty = text.toUpperCase();
        detectedCoverFields.add("Fakultas");
        inCoverAuthorList = false;
        idx++;
        continue;
      }

      if (
        /^(universitas|institut|sekolah\s+tinggi|politeknik|akademi|uin|iain|stain)\b/i.test(
          text
        )
      ) {
        cover.university = text.toUpperCase();
        detectedCoverFields.add("Universitas");
        inCoverAuthorList = false;
        idx++;
        continue;
      }

      if (/^(19|20)\d{2}(\/\d{4})?$/.test(text)) {
        cover.year = text.slice(0, 4);
        detectedCoverFields.add("Tahun");
        inCoverAuthorList = false;
        idx++;
        continue;
      }

      // Lookahead: a short non-numeric line immediately preceding a 4-digit year is the City (even without university label)
      const nextRawText = stripOuterMarkdownEmphasis(blocks[idx + 1]?.text || "");
      const followedByYear = /^(19|20)\d{2}(\/\d{4})?$/.test(nextRawText);
      if (
        !cover.city &&
        text.length <= 35 &&
        !/\d/.test(text) &&
        (followedByYear ||
          Boolean(cover.university || cover.faculty || cover.programStudy))
      ) {
        cover.city = stripAllMarkdownEmphasis(text).toUpperCase();
        detectedCoverFields.add("Kota");
        inCoverAuthorList = false;
        idx++;
        continue;
      }

      if (
        inCoverAuthorList &&
        text.length <= 50 &&
        !/^(program|fakultas|universitas|institut|sekolah|politeknik)/i.test(
          text
        )
      ) {
        cover.authors.push({
          id: createId("author"),
          name: normalizePersonName(text),
          nim: "",
        });
        detectedCoverFields.add("Penulis");
        idx++;
        continue;
      }

      if (!cover.title) {
        cover.title = text.replace(/^["“]|["”]$/g, "").toUpperCase();
        detectedCoverFields.add("Judul");
      } else if (
        !cover.courseName &&
        !cover.lecturerName &&
        cover.authors.length === 0 &&
        text.length < 120
      ) {
        cover.title = `${cover.title} ${text
          .replace(/^["“]|["”]$/g, "")
          .toUpperCase()}`;
      }
      idx++;
      continue;
    }

    if (state === "kata-pengantar") {
      if (
        text &&
        text.length < 50 &&
        /^[A-Za-z\s]+,\s*\d{0,2}\s*[A-Za-z]*\s*(19|20)\d{2}$/i.test(text)
      ) {
        signatureCityDate = text;
        idx++;
        continue;
      }
      if (text && /^(penulis|penyusun|tim\s+penulis)$/i.test(text)) {
        idx++;
        continue;
      }
      const blk = toContentBlock(raw);
      if (blk) kataPengantarBlocks.push(blk);
      idx++;
      continue;
    }

    if (state === "chapter") {
      if (/^\d+\.\d+/.test(text)) detectedNumberingVote.decimal++;
      if (/^[A-Z]\.\s+/.test(text)) detectedNumberingVote.alpha++;

      const sub2 = parseSubHeadingLevel2(raw, currentSubSectionOrigin);
      if (sub2) {
        startChildSubSection(sub2);
        idx++;
        continue;
      }

      const allowSingleNumberedLevel1 =
        currentSubSection === null || currentSubSectionOrigin === "numbered";
      const sub1 = parseSubHeadingLevel1(raw, allowSingleNumberedLevel1);
      if (sub1) {
        startSubSection(sub1.title, sub1.origin);
        idx++;
        continue;
      }

      const blk = toContentBlock(raw);
      if (blk) pushBodyBlock(blk);
      idx++;
      continue;
    }

    if (state === "bibliography") {
      if (raw.kind === "list" && raw.items) {
        for (const item of raw.items) {
          const normBib = normalizeBibliographyEntry(item);
          if (normBib.text) {
            bibliographyItems.push({ id: createId("bib"), text: normBib.text });
          }
        }
      } else if (rawTextLine) {
        const normBib = normalizeBibliographyEntry(rawTextLine);
        if (normBib.text) {
          bibliographyItems.push({ id: createId("bib"), text: normBib.text });
        }
      }
      idx++;
      continue;
    }

    idx++;
  }

  if (pendingAuthorName) {
    cover.authors.push({
      id: createId("author"),
      name: pendingAuthorName,
      nim: "",
    });
    detectedCoverFields.add("Penulis");
  }

  if (!cover.title) {
    cover.title = "JUDUL MAKALAH";
    warnings.push(
      "Judul makalah belum terdeteksi di bagian awal; silakan lengkapi di bagian Sampul."
    );
  }

  if (cover.authors.length === 0) {
    cover.authors.push({ id: createId("author"), name: "", nim: "" });
  }

  if (chapters.length === 0) {
    warnings.push(
      "Belum ada BAB yang terdeteksi. Sistem membuat kerangka BAB I Pendahuluan."
    );
    chapters.push({
      id: createId("ch"),
      title: "PENDAHULUAN",
      blocks: [],
      sections: [
        {
          id: createId("sec"),
          title: "Latar Belakang",
          blocks: [],
          children: [],
        },
      ],
    });
  }

  const inferredNumberingStyle =
    detectedNumberingVote.decimal > detectedNumberingVote.alpha
      ? "decimal"
      : baseFormatConfig.numberingStyle;

  const subSectionCount = chapters.reduce(
    (acc, ch) =>
      acc +
      ch.sections.length +
      ch.sections.reduce((sAcc, s) => sAcc + s.children.length, 0),
    0
  );

  if (
    bibliographyItems.some((item) =>
      /^(?:https?:\/\/|www\.)/i.test(item.text.replace(/^\*+/, "").trim())
    )
  ) {
    warnings.push(
      "Ditemukan referensi berupa tautan/URL mentah di Daftar Pustaka tanpa nama penulis atau institusi; lengkapi nama penulis/organisasi dan tahun bila diperlukan."
    );
  }

  if (!cover.city && !signatureCityDate) {
    warnings.push(
      "Kota penyusunan belum terdeteksi di bagian Sampul; silakan lengkapi field Kota jika diperlukan."
    );
  }

  const autoSignatureCityDate = signatureCityDate
    ? normalizeAcademicPunctuation(signatureCityDate)
    : formatSignatureCityDate(cover.city, cover.year);

  const paper: PaperDocument = {
    cover,
    formatConfig: {
      ...baseFormatConfig,
      numberingStyle: inferredNumberingStyle,
    },
    frontMatter: {
      includeKataPengantar: kataPengantarBlocks.length > 0,
      kataPengantarTitle: "KATA PENGANTAR",
      kataPengantarBlocks:
        kataPengantarBlocks.length > 0
          ? kataPengantarBlocks
          : [
              {
                id: createId("p"),
                type: "paragraph",
                text: "Puji syukur kehadirat Tuhan Yang Maha Esa atas rahmat dan karunia-Nya sehingga makalah ini dapat diselesaikan dengan baik.",
                indent: true,
              },
            ],
      signatureCityDate: autoSignatureCityDate,
      signatureLabel: "Penulis",
      includeDaftarIsi: true,
    },
    chapters,
    bibliography: {
      includeDaftarPustaka: bibliographyItems.length > 0,
      title: "DAFTAR PUSTAKA",
      autoSortAlphabetical: true,
      items: bibliographyItems,
    },
  };

  return {
    paper,
    report: {
      detectedCoverFields: Array.from(detectedCoverFields),
      hasKataPengantar: kataPengantarBlocks.length > 0,
      chapterCount: chapters.length,
      subSectionCount,
      bibliographyCount: bibliographyItems.length,
      warnings,
    },
  };
}

export function parseRawTextToPaper(
  rawText: string,
  baseFormatConfig: FormatConfig = DEFAULT_FORMAT_CONFIG
): { paper: PaperDocument; report: ParseReport } {
  const blocks = rawTextToInputBlocks(rawText);
  return classifyBlocksToPaper(blocks, baseFormatConfig);
}

import { DEFAULT_FORMAT_CONFIG, createId } from "@/lib/presets";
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
  ordered?: boolean;
  items?: string[];
  headers?: string[];
  rows?: string[][];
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

function stripTrailingDotsAndPageNum(line: string): boolean {
  // Matches manual TOC lines like "BAB I PENDAHULUAN .......... 1" or "A. Latar Belakang ... 3"
  return /\.{4,}\s*([ivxlcdm]+|\d+)\s*$/i.test(line);
}

/**
 * Converts raw pasted plain text into normalized RawInputBlock[]
 */
export function rawTextToInputBlocks(rawText: string): RawInputBlock[] {
  const rawLines = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const blocks: RawInputBlock[] = [];

  let i = 0;
  while (i < rawLines.length) {
    const line = cleanLine(rawLines[i]);
    if (!line) {
      i++;
      continue;
    }

    // Markdown headings (#, ##, ###)
    const mdMatch = /^(#{1,3})\s+(.+)$/.exec(line);
    if (mdMatch) {
      const level = mdMatch[1].length;
      const text = cleanLine(mdMatch[2]);
      blocks.push({
        kind: level === 1 ? "heading1" : level === 2 ? "heading2" : "heading3",
        text,
      });
      i++;
      continue;
    }

    // Unordered bullet list (-, *, •, ▪)
    const ulMatch = /^(?:[-*•▪◦])\s+(.+)$/.exec(line);
    if (ulMatch) {
      const items: string[] = [cleanLine(ulMatch[1])];
      i++;
      while (i < rawLines.length) {
        const nextLine = cleanLine(rawLines[i]);
        const nextUl = /^(?:[-*•▪◦])\s+(.+)$/.exec(nextLine);
        if (!nextUl) break;
        items.push(cleanLine(nextUl[1]));
        i++;
      }
      blocks.push({ kind: "list", ordered: false, items });
      continue;
    }

    // Ordered numbered list ("1. ...", "2. ..." or "1) ...") vs single heading
    // Note: Do NOT treat "1.1 Latar Belakang" as a numbered list item
    const olMatch = /^(\d+)[.)]\s+(.+)$/.exec(line);
    const isDecimalHeading = /^\d+\.\d+/.test(line);
    if (olMatch && !isDecimalHeading) {
      // Peek ahead to see if there is a "2. " or if the item is clearly a sentence
      const collected: string[] = [cleanLine(olMatch[2])];
      let j = i + 1;
      let expectedNum = Number(olMatch[1]) + 1;
      while (j < rawLines.length) {
        const nextLine = cleanLine(rawLines[j]);
        if (!nextLine) break;
        if (/^\d+\.\d+/.test(nextLine)) break;
        const nextOl = /^(\d+)[.)]\s+(.+)$/.exec(nextLine);
        if (!nextOl || Number(nextOl[1]) !== expectedNum) break;
        collected.push(cleanLine(nextOl[2]));
        expectedNum++;
        j++;
      }

      const looksLikeSentence =
        /[.?!"”)]$/.test(collected[0]) || collected[0].length > 55;

      if (collected.length >= 2 || looksLikeSentence) {
        blocks.push({ kind: "list", ordered: true, items: collected });
        i = j;
        continue;
      }
    }

    blocks.push({ kind: "paragraph", text: line });
    i++;
  }

  return blocks;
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

function isLikelyHeadingLine(text: string): boolean {
  if (text.length > 120) return false;
  // Headings rarely end with a full stop unless abbreviated
  if (/\.\s*$/.test(text) && !/\b(dkk|dll|dsb|pt|cv|tbk|no)\.\s*$/i.test(text)) {
    return false;
  }
  return true;
}

function parseSubHeadingLevel1(block: RawInputBlock): string | null {
  const text = cleanLine(block.text || "")
    .replace(/^\*\*\*(.+)\*\*\*$/, "$1")
    .replace(/^\*\*(.+)\*\*$/, "$1")
    .trim();
  if (!text) return null;

  // Decimal level 1: "1.1 Latar Belakang" (but NOT "1.1.1 ...")
  const dec1 = /^\d+\.\d+(?!\.\d)\s*\.?\s+(.+)$/.exec(text);
  if (dec1 && isLikelyHeadingLine(dec1[1])) {
    return cleanLine(dec1[1]);
  }

  // Alpha level 1: "A. Latar Belakang"
  const alpha1 = /^[A-Z]\.\s+(.+)$/.exec(text);
  if (alpha1 && isLikelyHeadingLine(alpha1[1])) {
    return cleanLine(alpha1[1]);
  }

  // Known academic sub-bab titles without prefix
  if (KNOWN_SUBSECTION_RE.test(text)) {
    return cleanLine(text.replace(/[\s:]+$/, ""));
  }

  if (block.kind === "heading2" && isLikelyHeadingLine(text)) {
    return cleanLine(
      text
        .replace(/^\d+\.\d+\.?\s+/, "")
        .replace(/^[A-Z]\.\s+/, "")
    );
  }

  return null;
}

function parseSubHeadingLevel2(block: RawInputBlock): string | null {
  const text = cleanLine(block.text || "")
    .replace(/^\*\*\*(.+)\*\*\*$/, "$1")
    .replace(/^\*\*(.+)\*\*$/, "$1")
    .trim();
  if (!text) return null;

  // Decimal level 2: "1.1.1 Pengertian"
  const dec2 = /^\d+\.\d+\.\d+\.?\s+(.+)$/.exec(text);
  if (dec2 && isLikelyHeadingLine(dec2[1])) {
    return cleanLine(dec2[1]);
  }

  if (block.kind === "heading3" && isLikelyHeadingLine(text)) {
    return cleanLine(
      text
        .replace(/^\d+\.\d+\.\d+\.?\s+/, "")
        .replace(/^\d+\.\s+/, "")
    );
  }

  return null;
}

function parseAuthorLine(line: string): AuthorInfo | null {
  const cleaned = line.replace(/^(?:\d+[.)]|[-•*])\s*/, "").trim();
  if (!cleaned) return null;

  // Pattern 1: "Andi Pratama (230101001)" or "Andi Pratama (NIM: 230101001)"
  const parenMatch = /^(.+?)\s*\(\s*(?:nim\s*[:.\-]?\s*)?([A-Za-z0-9./\-]{5,20})\s*\)$/i.exec(
    cleaned
  );
  if (parenMatch) {
    return {
      id: createId("author"),
      name: cleanLine(parenMatch[1]),
      nim: cleanLine(parenMatch[2]),
    };
  }

  // Pattern 2: "Andi Pratama - 230101001" or "Andi Pratama / 230101001" or "Andi Pratama : 230101001"
  const sepMatch = /^([^0-9:\/\-]{3,60})\s*[:\/\-–]\s*(?:nim\s*[:.\-]?\s*)?(\d[A-Za-z0-9./\-]{4,19})$/i.exec(
    cleaned
  );
  if (sepMatch && !/^(mata\s*kuliah|dosen|prodi|program|fakultas|tahun)/i.test(sepMatch[1])) {
    return {
      id: createId("author"),
      name: cleanLine(sepMatch[1]),
      nim: cleanLine(sepMatch[2]),
    };
  }

  return null;
}

function toContentBlock(raw: RawInputBlock): ContentBlock | null {
  if (raw.kind === "list" && raw.items && raw.items.length > 0) {
    return {
      id: createId("list"),
      type: "list",
      ordered: Boolean(raw.ordered),
      items: raw.items,
    };
  }
  if (raw.kind === "table" && (raw.headers?.length || raw.rows?.length)) {
    return {
      id: createId("tbl"),
      type: "table",
      headers: raw.headers || [],
      rows: raw.rows || [],
      caption: raw.caption,
    };
  }
  if (raw.kind === "image" && raw.dataUrl) {
    return {
      id: createId("img"),
      type: "image",
      dataUrl: raw.dataUrl,
      caption: raw.caption,
      widthCm: 10,
    };
  }
  const text = cleanLine(raw.text || "");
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
  blocks: RawInputBlock[],
  baseFormatConfig: FormatConfig = DEFAULT_FORMAT_CONFIG
): { paper: PaperDocument; report: ParseReport } {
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
  let currentChildSubSection = null as SubSectionNode | null;

  const detectedNumberingVote = { decimal: 0, alpha: 0 };

  const startChapter = (rawTitle: string) => {
    const cleanedTitle = cleanLine(rawTitle).toUpperCase() || "BAB BARU";
    currentChapter = {
      id: createId("ch"),
      title: cleanedTitle,
      blocks: [],
      sections: [],
    };
    chapters.push(currentChapter);
    currentSubSection = null;
    currentChildSubSection = null;
    state = "chapter";
  };

  const startSubSection = (title: string) => {
    if (!currentChapter) {
      startChapter("PENDAHULUAN");
    }
    currentSubSection = {
      id: createId("sec"),
      title,
      blocks: [],
      children: [],
    };
    currentChapter!.sections.push(currentSubSection);
    currentChildSubSection = null;
  };

  const startChildSubSection = (title: string) => {
    if (!currentSubSection) {
      startSubSection(title);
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
    // Unwrap outer **bold** or *italic* for structural heading detection while preserving inline styles in body paragraphs
    const text = rawTextLine
      .replace(/^\*\*\*(.+)\*\*\*$/, "$1")
      .replace(/^\*\*(.+)\*\*$/, "$1")
      .trim();

    // Skip manual TOC dotted lines anywhere in front matter
    if (text && stripTrailingDotsAndPageNum(text) && state !== "bibliography") {
      idx++;
      continue;
    }

    // 1. Check top-level Structural Section Boundaries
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
        let nextTitle = "PEMBAHASAN";
        const peek = blocks[idx + 1];
        const peekText = cleanLine(peek?.text || "")
          .replace(/^\*\*\*(.+)\*\*\*$/, "$1")
          .replace(/^\*\*(.+)\*\*$/, "$1")
          .trim();
        if (
          peek &&
          peekText &&
          peekText.length < 90 &&
          !BAB_ONLY_RE.test(peekText) &&
          !BAB_WITH_TITLE_RE.test(peekText) &&
          !/^[A-Z]\.\s+/.test(peekText) &&
          !/^\d+\.\d+/.test(peekText)
        ) {
          nextTitle = peekText;
          idx += 2;
        } else {
          idx += 1;
        }
        startChapter(nextTitle);
        continue;
      }

      // Implicit chapter heading without "BAB" prefix (e.g., standalone "PENDAHULUAN", "PEMBAHASAN", "PENUTUP")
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

      // Standalone "KESIMPULAN" when user didn't write "BAB III PENUTUP"
      if (STANDALONE_KESIMPULAN_RE.test(text) && state === "chapter") {
        if (!currentChapter || !/penutup|kesimpulan|simpulan/i.test(currentChapter.title)) {
          startChapter("PENUTUP");
        }
        startSubSection("Kesimpulan");
        idx++;
        continue;
      }

      if (
        STANDALONE_SARAN_RE.test(text) &&
        state === "chapter" &&
        currentChapter &&
        /penutup|kesimpulan|simpulan/i.test(currentChapter.title)
      ) {
        startSubSection("Saran");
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

      // Check if user pasted a body paragraph without any BAB I or Kata Pengantar!
      if (text.length > 200) {
        warnings.push(
          "Ditemukan paragraf panjang di bagian awal tanpa label 'BAB I'. Sistem otomatis memasukkannya ke BAB I PENDAHULUAN."
        );
        startChapter("PENDAHULUAN");
        startSubSection("Latar Belakang");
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
            cover.authors.push({ id: createId("author"), name: item, nim: "" });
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
        cover.courseName = cleanLine(mkMatch[1]);
        detectedCoverFields.add("Mata Kuliah");
        inCoverAuthorList = false;
        idx++;
        continue;
      }

      const dosenMatch = /^dosen(\s+pengampu|\s+pembimbing)?\s*[:\-]\s*(.+)$/i.exec(
        text
      );
      if (dosenMatch) {
        cover.lecturerName = cleanLine(dosenMatch[2]);
        detectedCoverFields.add("Dosen Pengampu");
        inCoverAuthorList = false;
        idx++;
        continue;
      }

      if (/^(disusun\s+oleh|oleh|penyusun|nama\s+kelompok|anggota(\s+kelompok)?)(\s*\d*)?\s*[:\-]?$/i.test(text)) {
        inCoverAuthorList = true;
        idx++;
        continue;
      }

      const namaField = /^nama\s*[:\-]\s*(.+)$/i.exec(text);
      if (namaField) {
        pendingAuthorName = cleanLine(namaField[1]);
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
        cover.programStudy = text.replace(/^prodi\s*[:\-]?\s*/i, "PROGRAM STUDI ").toUpperCase();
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

      if (
        inCoverAuthorList &&
        text.length <= 50 &&
        !/^(program|fakultas|universitas|institut|sekolah|politeknik)/i.test(text)
      ) {
        cover.authors.push({ id: createId("author"), name: text, nim: "" });
        detectedCoverFields.add("Penulis");
        idx++;
        continue;
      }

      // City right after university/faculty/prodi
      if (
        (cover.university || cover.faculty || cover.programStudy) &&
        !cover.city &&
        text.length <= 35 &&
        !/\d/.test(text)
      ) {
        cover.city = text.toUpperCase();
        detectedCoverFields.add("Kota");
        idx++;
        continue;
      }

      // Otherwise treat as title (or append multi-line title)
      if (!cover.title) {
        cover.title = text.replace(/^["“]|["”]$/g, "").toUpperCase();
        detectedCoverFields.add("Judul");
      } else if (
        !cover.courseName &&
        !cover.lecturerName &&
        cover.authors.length === 0 &&
        text.length < 120
      ) {
        cover.title = `${cover.title} ${text.replace(/^["“]|["”]$/g, "").toUpperCase()}`;
      }
      idx++;
      continue;
    }

    if (state === "kata-pengantar") {
      // Detect signature date line near the end e.g., "Bandung, November 2026"
      if (
        text &&
        text.length < 50 &&
        /^[A-Za-z\s]+,\s*\d{0,2}\s*[A-Za-z]+\s+(19|20)\d{2}$/i.test(text)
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
      // Track numbering preference vote from input
      if (/^\d+\.\d+/.test(text)) detectedNumberingVote.decimal++;
      if (/^[A-Z]\.\s+/.test(text)) detectedNumberingVote.alpha++;

      const sub2 = parseSubHeadingLevel2(raw);
      if (sub2) {
        startChildSubSection(sub2);
        idx++;
        continue;
      }

      const sub1 = parseSubHeadingLevel1(raw);
      if (sub1) {
        startSubSection(sub1);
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
          const c = cleanLine(item);
          if (c) bibliographyItems.push({ id: createId("bib"), text: c });
        }
      } else if (text) {
        const stripped = text.replace(/^(?:\[\d+\]|\d+[.)]|[-•*])\s*/, "").trim();
        if (stripped) {
          bibliographyItems.push({ id: createId("bib"), text: stripped });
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
    warnings.push("Judul makalah belum terdeteksi di bagian awal; silakan lengkapi di tab Cover.");
  }

  if (cover.authors.length === 0) {
    cover.authors.push({ id: createId("author"), name: "", nim: "" });
  }

  if (chapters.length === 0) {
    warnings.push("Belum ada BAB yang terdeteksi. Sistem membuat kerangka BAB I Pendahuluan.");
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
      signatureCityDate:
        signatureCityDate ||
        `${cover.city ? cover.city.charAt(0) + cover.city.slice(1).toLowerCase() : "Jakarta"}, ${cover.year}`,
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

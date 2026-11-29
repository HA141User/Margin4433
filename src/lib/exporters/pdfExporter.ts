import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import {
  NestedListNode,
  buildNestedListTree,
  cmToPt,
  formatChapterLabel,
  formatSubSectionPrefix,
  parseInlineRuns,
  toRoman,
} from "@/lib/presets";
import { ContentBlock, PaperDocument } from "@/types/paper";

interface PdfMakeLike {
  createPdf: (docDef: TDocumentDefinitions) => {
    getBuffer: () => Promise<Uint8Array | Buffer>;
    getBlob?: () => Promise<Blob>;
  };
  addFonts: (fonts: Record<string, Record<string, string>>) => void;
  addVirtualFileSystem?: (vfs: Record<string, string>) => void;
}

let cachedPdfMake: PdfMakeLike | null = null;
let fontsInitialized = false;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function getConfiguredPdfMake(): Promise<PdfMakeLike> {
  if (cachedPdfMake && fontsInitialized) {
    return cachedPdfMake;
  }

  const mod = await import("pdfmake/build/pdfmake");
  const pm = ((mod as unknown as { default?: PdfMakeLike }).default ||
    mod) as unknown as PdfMakeLike;

  const fontFiles = [
    "Tinos-Regular.ttf",
    "Tinos-Bold.ttf",
    "Tinos-Italic.ttf",
    "Tinos-BoldItalic.ttf",
  ];

  const vfs: Record<string, string> = {};
  await Promise.all(
    fontFiles.map(async (fileName) => {
      const res = await fetch(`/fonts/${fileName}`);
      if (!res.ok) {
        throw new Error(`Gagal memuat font PDF: ${fileName}`);
      }
      const ab = await res.arrayBuffer();
      vfs[fileName] = arrayBufferToBase64(ab);
    })
  );

  pm.addVirtualFileSystem?.(vfs);
  pm.addFonts({
    Tinos: {
      normal: "Tinos-Regular.ttf",
      bold: "Tinos-Bold.ttf",
      italics: "Tinos-Italic.ttf",
      bolditalics: "Tinos-BoldItalic.ttf",
    },
  });

  cachedPdfMake = pm;
  fontsInitialized = true;
  return pm;
}

interface TocRecord {
  markerId: string;
  label: string;
  level: 1 | 2 | 3;
}

export interface LayoutMetrics {
  frontStartPage: number | null;
  bodyStartPage: number | null;
  chapterStartPages: Set<number>;
  markerPages: Map<string, number>;
}

function inlineRunsToPdfText(text: string): Content[] {
  return parseInlineRuns(text).map((r) => ({
    text: r.text,
    bold: r.bold,
    italics: r.italic,
  }));
}

function renderNestedPdfList(
  nodes: NestedListNode[],
  ordered: boolean,
  depth: number,
  lineHeight: number
): Content {
  const items: Content[] = nodes.map((node) => {
    const primary: Content = {
      text: inlineRunsToPdfText(node.text),
      alignment: "justify",
      lineHeight,
      margin: [0, 0, 0, 3],
    };
    if (node.children.length === 0) {
      return primary;
    }
    return {
      stack: [
        primary,
        renderNestedPdfList(node.children, ordered, depth + 1, lineHeight),
      ],
    };
  });

  if (ordered) {
    const listType =
      depth === 0 ? "decimal" : depth === 1 ? "lower-alpha" : "lower-roman";
    return {
      ol: items,
      type: listType,
      margin: [depth === 0 ? 14 : 12, 0, 0, depth === 0 ? 6 : 2],
    };
  }

  return {
    ul: items,
    type: depth === 0 ? "disc" : depth === 1 ? "circle" : "square",
    margin: [depth === 0 ? 14 : 12, 0, 0, depth === 0 ? 6 : 2],
  };
}

function renderBlocksToPdfContent(
  blocks: ContentBlock[],
  doc: PaperDocument
): Content[] {
  const out: Content[] = [];
  const lineHeight =
    doc.formatConfig.lineSpacing === 2.0
      ? 1.65
      : doc.formatConfig.lineSpacing === 1.5
        ? 1.35
        : 1.15;
  const indentPt = cmToPt(doc.formatConfig.firstLineIndentCm);

  for (const block of blocks) {
    if (block.type === "paragraph") {
      if (!block.text.trim()) continue;
      const align = block.align || "justify";
      out.push({
        text: inlineRunsToPdfText(block.text),
        alignment: align,
        leadingIndent:
          block.indent !== false && align === "justify" ? indentPt : 0,
        lineHeight,
        margin: [0, 0, 0, 6],
      });
    } else if (block.type === "list") {
      const tree = buildNestedListTree(block.items, block.levels);
      if (tree.length === 0) continue;
      out.push(renderNestedPdfList(tree, block.ordered, 0, lineHeight));
    } else if (block.type === "table") {
      const showHeader = block.hasHeader !== false && block.headers.length > 0;
      const colCount = Math.max(
        showHeader ? block.headers.length : 0,
        ...block.rows.map((r) => r.length),
        1
      );
      const bodyRows: Content[][] = [];
      if (showHeader) {
        bodyRows.push(
          Array.from({ length: colCount }, (_, i) => ({
            text: inlineRunsToPdfText(block.headers[i] || ""),
            bold: true,
            alignment: "center",
            margin: [4, 4, 4, 4],
          }))
        );
      }
      for (const r of block.rows) {
        bodyRows.push(
          Array.from({ length: colCount }, (_, i) => ({
            text: inlineRunsToPdfText(r[i] || ""),
            margin: [4, 3, 4, 3],
          }))
        );
      }
      if (bodyRows.length > 0) {
        out.push({
          table: {
            headerRows: showHeader ? 1 : 0,
            widths: Array(colCount).fill("*"),
            body: bodyRows,
          },
          margin: [0, 6, 0, block.caption ? 3 : 10],
        });
        if (block.caption) {
          out.push({
            text: block.caption,
            italics: true,
            fontSize: doc.formatConfig.fontSizePt - 1,
            alignment: "center",
            margin: [0, 0, 0, 10],
          });
        }
      }
    } else if (block.type === "image" && block.dataUrl) {
      out.push({
        image: block.dataUrl,
        width: cmToPt(block.widthCm || 10),
        alignment: "center",
        margin: [0, 8, 0, block.caption ? 4 : 10],
      });
      if (block.caption) {
        out.push({
          text: block.caption,
          italics: true,
          fontSize: doc.formatConfig.fontSizePt - 1,
          alignment: "center",
          margin: [0, 0, 0, 10],
        });
      }
    }
  }

  return out;
}

export function formatLogicalPageNum(
  physicalPage: number | undefined,
  metrics: LayoutMetrics
): string {
  if (!physicalPage) return "";
  if (metrics.bodyStartPage !== null && physicalPage >= metrics.bodyStartPage) {
    return String(physicalPage - metrics.bodyStartPage + 1);
  }
  if (
    metrics.frontStartPage !== null &&
    physicalPage >= metrics.frontStartPage
  ) {
    return toRoman(physicalPage - metrics.frontStartPage + 1, true);
  }
  return "";
}

/**
 * Emits an explicit standalone page-break node BEFORE a marker heading so that
 * the marker node itself does NOT carry `pageBreak: "before"` (pdfmake skips
 * `pageBreakBefore` callbacks on nodes that already have `pageBreak === "before"`).
 */
function pushPageBreak(content: Content[]) {
  content.push({ text: "", pageBreak: "before" });
}

export function buildPdfDefinition(
  doc: PaperDocument,
  passMetrics?: LayoutMetrics
): {
  docDefinition: TDocumentDefinitions;
  collectedMetrics: LayoutMetrics;
} {
  const { cover, formatConfig, frontMatter, chapters, bibliography } = doc;
  const fontSize = formatConfig.fontSizePt;
  const lineHeight =
    formatConfig.lineSpacing === 2.0
      ? 1.65
      : formatConfig.lineSpacing === 1.5
        ? 1.35
        : 1.15;

  const leftPt = cmToPt(formatConfig.marginsCm.left);
  const topPt = cmToPt(formatConfig.marginsCm.top);
  const rightPt = cmToPt(formatConfig.marginsCm.right);
  const bottomPt = cmToPt(formatConfig.marginsCm.bottom);

  const tocRecords: TocRecord[] = [];
  if (frontMatter.includeKataPengantar) {
    tocRecords.push({
      markerId: "MARKER_KP",
      label: (frontMatter.kataPengantarTitle || "KATA PENGANTAR").toUpperCase(),
      level: 1,
    });
  }
  if (frontMatter.includeDaftarIsi) {
    tocRecords.push({
      markerId: "MARKER_DI",
      label: "DAFTAR ISI",
      level: 1,
    });
  }
  chapters.forEach((ch, chIdx) => {
    const babLabel = formatChapterLabel(chIdx, formatConfig.chapterNumberType);
    tocRecords.push({
      markerId: `MARKER_CH_${chIdx}`,
      label: `${babLabel} ${ch.title.toUpperCase()}`,
      level: 1,
    });
    ch.sections.forEach((sec, secIdx) => {
      const prefix = formatSubSectionPrefix(
        formatConfig.numberingStyle,
        chIdx,
        secIdx
      );
      tocRecords.push({
        markerId: `MARKER_SEC_${chIdx}_${secIdx}`,
        label: `${prefix} ${sec.title}`,
        level: 2,
      });
      sec.children.forEach((sub, subIdx) => {
        const subPrefix = formatSubSectionPrefix(
          formatConfig.numberingStyle,
          chIdx,
          secIdx,
          subIdx
        );
        tocRecords.push({
          markerId: `MARKER_SUB_${chIdx}_${secIdx}_${subIdx}`,
          label: `${subPrefix} ${sub.title}`,
          level: 3,
        });
      });
    });
  });
  if (
    bibliography.includeDaftarPustaka &&
    bibliography.items.some((i) => i.text.trim())
  ) {
    tocRecords.push({
      markerId: "MARKER_BIB",
      label: (bibliography.title || "DAFTAR PUSTAKA").toUpperCase(),
      level: 1,
    });
  }

  const content: Content[] = [];

  // 1. COVER PAGE
  const coverStack: Content[] = [];
  if (cover.paperTypeLabel.trim()) {
    coverStack.push({
      text: cover.paperTypeLabel.trim().toUpperCase(),
      bold: true,
      fontSize: fontSize + 2,
      alignment: "center",
      margin: [0, 10, 0, 16],
    });
  }
  coverStack.push({
    text: (cover.title || "JUDUL MAKALAH").toUpperCase(),
    bold: true,
    fontSize: fontSize + 2,
    alignment: "center",
    lineHeight: 1.3,
    margin: [0, 0, 0, 14],
  });
  if (cover.subtitle.trim()) {
    coverStack.push({
      text: inlineRunsToPdfText(cover.subtitle.trim()),
      alignment: "center",
      margin: [0, 0, 0, 22],
    });
  }
  if (cover.logoDataUrl) {
    const logoPt = cmToPt(cover.logoSizeCm ?? 5);
    coverStack.push({
      image: cover.logoDataUrl,
      fit: [logoPt, logoPt],
      alignment: "center",
      margin: [0, 12, 0, 24],
    });
  } else {
    coverStack.push({ text: "", margin: [0, 36, 0, 36] });
  }

  if (cover.courseName.trim()) {
    coverStack.push({
      text: `Mata Kuliah: ${cover.courseName.trim()}`,
      alignment: "center",
      margin: [0, 0, 0, 4],
    });
  }
  if (cover.lecturerName.trim()) {
    coverStack.push({
      text: `Dosen Pengampu: ${cover.lecturerName.trim()}`,
      alignment: "center",
      margin: [0, 0, 0, 20],
    });
  }

  const validAuthors = cover.authors.filter(
    (a) => a.name.trim() || a.nim.trim()
  );
  if (validAuthors.length > 0) {
    coverStack.push({
      text: "Disusun Oleh:",
      bold: true,
      alignment: "center",
      margin: [0, 6, 0, 8],
    });
    coverStack.push({
      columns: [
        { width: "*", text: "" },
        {
          width: 260,
          table: {
            widths: ["*", "auto"],
            body: validAuthors.map((a) => [
              {
                text: a.name.trim() || "-",
                border: [false, false, false, false],
              },
              {
                text: a.nim.trim() ? `(${a.nim.trim()})` : "",
                alignment: "right",
                border: [false, false, false, false],
              },
            ]),
          },
          layout: "noBorders",
        },
        { width: "*", text: "" },
      ],
      margin: [0, 0, 0, 40],
    });
  }

  for (const instLine of [
    cover.programStudy,
    cover.faculty,
    cover.university,
    cover.city,
    cover.year,
  ]) {
    if (instLine.trim()) {
      coverStack.push({
        text: instLine.trim().toUpperCase(),
        bold: true,
        alignment: "center",
        margin: [0, 0, 0, 3],
      });
    }
  }

  content.push({
    stack: coverStack,
  });

  // 2. FRONT MATTER (Kata Pengantar & Daftar Isi)
  if (frontMatter.includeKataPengantar) {
    pushPageBreak(content);
    content.push({
      id: "MARKER_KP",
      text: (frontMatter.kataPengantarTitle || "KATA PENGANTAR").toUpperCase(),
      bold: true,
      fontSize: fontSize + 1,
      alignment: "center",
      margin: [0, 0, 0, 18],
    });
    content.push(
      ...renderBlocksToPdfContent(frontMatter.kataPengantarBlocks, doc)
    );

    if (
      frontMatter.signatureCityDate.trim() ||
      frontMatter.signatureLabel.trim()
    ) {
      content.push({
        text: frontMatter.signatureCityDate.trim(),
        alignment: "right",
        margin: [0, 24, 0, 36],
      });
      content.push({
        text: frontMatter.signatureLabel.trim() || "Penulis",
        alignment: "right",
      });
    }
  }

  if (frontMatter.includeDaftarIsi) {
    pushPageBreak(content);
    content.push({
      id: "MARKER_DI",
      text: "DAFTAR ISI",
      bold: true,
      fontSize: fontSize + 1,
      alignment: "center",
      margin: [0, 0, 0, 18],
    });

    for (const rec of tocRecords) {
      const pageStr = passMetrics
        ? formatLogicalPageNum(
            passMetrics.markerPages.get(rec.markerId),
            passMetrics
          )
        : "1";
      const leftPad = rec.level === 1 ? 0 : rec.level === 2 ? 14 : 28;
      content.push({
        margin: [leftPad, rec.level === 1 ? 4 : 1.5, 0, 1.5],
        table: {
          widths: ["auto", "*", 30],
          body: [
            [
              {
                text: rec.label,
                bold: rec.level === 1,
                border: [false, false, false, false],
              },
              {
                text: "",
                border: [false, false, false, true],
              },
              {
                text: pageStr,
                bold: rec.level === 1,
                alignment: "right",
                verticalAlignment: "bottom",
                border: [false, false, false, false],
              },
            ],
          ],
        },
        layout: {
          hLineWidth: (i) => (i === 1 ? 0.75 : 0),
          vLineWidth: () => 0,
          hLineColor: () => "#444444",
          hLineStyle: () => ({ dash: { length: 1, space: 2.5 } }),
          paddingLeft: (i) => (i === 0 ? 0 : 4),
          paddingRight: (i) => (i === 2 ? 0 : 4),
          paddingTop: () => 0,
          paddingBottom: () => 2,
        },
      });
    }
  }

  // 3. CHAPTERS (BAB I .. N)
  chapters.forEach((ch, chIdx) => {
    const babLabel = formatChapterLabel(chIdx, formatConfig.chapterNumberType);
    pushPageBreak(content);
    content.push({
      id: `MARKER_CH_${chIdx}`,
      text: `${babLabel}\n${ch.title.toUpperCase()}`,
      bold: true,
      fontSize: fontSize + 1,
      alignment: "center",
      lineHeight: 1.3,
      margin: [0, 0, 0, 18],
    });

    content.push(...renderBlocksToPdfContent(ch.blocks, doc));

    ch.sections.forEach((sec, secIdx) => {
      const prefix = formatSubSectionPrefix(
        formatConfig.numberingStyle,
        chIdx,
        secIdx
      );
      content.push({
        id: `MARKER_SEC_${chIdx}_${secIdx}`,
        text: `${prefix} ${sec.title}`,
        bold: true,
        alignment: "left",
        margin: [0, 10, 0, 6],
      });

      content.push(...renderBlocksToPdfContent(sec.blocks, doc));

      sec.children.forEach((sub, subIdx) => {
        const subPrefix = formatSubSectionPrefix(
          formatConfig.numberingStyle,
          chIdx,
          secIdx,
          subIdx
        );
        content.push({
          id: `MARKER_SUB_${chIdx}_${secIdx}_${subIdx}`,
          text: `${subPrefix} ${sub.title}`,
          bold: true,
          alignment: "left",
          margin: [0, 8, 0, 4],
        });
        content.push(...renderBlocksToPdfContent(sub.blocks, doc));
      });
    });
  });

  // 4. BIBLIOGRAPHY
  if (
    bibliography.includeDaftarPustaka &&
    bibliography.items.some((i) => i.text.trim())
  ) {
    pushPageBreak(content);
    content.push({
      id: "MARKER_BIB",
      text: (bibliography.title || "DAFTAR PUSTAKA").toUpperCase(),
      bold: true,
      fontSize: fontSize + 1,
      alignment: "center",
      margin: [0, 0, 0, 18],
    });

    const entries = [...bibliography.items].filter((i) => i.text.trim());
    if (bibliography.autoSortAlphabetical) {
      entries.sort((a, b) =>
        a.text
          .replace(/^\*+/, "")
          .localeCompare(b.text.replace(/^\*+/, ""), "id")
      );
    }

    const hangingPt = cmToPt(1.27);
    for (const entry of entries) {
      content.push({
        text: inlineRunsToPdfText(entry.text),
        alignment: "justify",
        leadingIndent: -hangingPt,
        margin: [hangingPt, 0, 0, 8],
        lineHeight: 1.15,
      });
    }
  }

  const collectedMetrics: LayoutMetrics = {
    frontStartPage: null,
    bodyStartPage: null,
    chapterStartPages: new Set<number>(),
    markerPages: new Map<string, number>(),
  };

  const activeMetrics = passMetrics || collectedMetrics;

  const docDefinition: TDocumentDefinitions = {
    pageSize: "A4",
    pageMargins: [leftPt, topPt, rightPt, bottomPt],
    defaultStyle: {
      font: "Tinos",
      fontSize,
      lineHeight,
      color: "#000000",
    },
    pageBreakBefore: (currentNode) => {
      const nodeId = (currentNode as unknown as { id?: string }).id;
      const pageNum =
        currentNode.pageNumbers?.[0] ?? currentNode.startPosition?.pageNumber;
      if (nodeId && typeof pageNum === "number") {
        if (!collectedMetrics.markerPages.has(nodeId)) {
          collectedMetrics.markerPages.set(nodeId, pageNum);
        }
        if (
          (nodeId === "MARKER_KP" || nodeId === "MARKER_DI") &&
          collectedMetrics.frontStartPage === null
        ) {
          collectedMetrics.frontStartPage = pageNum;
        }
        if (
          (nodeId === "MARKER_CH_0" ||
            (chapters.length === 0 && nodeId === "MARKER_BIB")) &&
          collectedMetrics.bodyStartPage === null
        ) {
          collectedMetrics.bodyStartPage = pageNum;
        }
        if (nodeId.startsWith("MARKER_CH_") || nodeId === "MARKER_BIB") {
          collectedMetrics.chapterStartPages.add(pageNum);
        }
      }
      return false;
    },
    header: (currentPage) => {
      if (formatConfig.pageNumberMode !== "academic-standard") {
        return { text: "" };
      }
      if (
        activeMetrics.bodyStartPage !== null &&
        currentPage >= activeMetrics.bodyStartPage &&
        !activeMetrics.chapterStartPages.has(currentPage)
      ) {
        const arabic = String(currentPage - activeMetrics.bodyStartPage + 1);
        return {
          text: arabic,
          alignment: "right",
          margin: [leftPt, Math.max(18, topPt - 28), rightPt, 0],
          fontSize,
        };
      }
      return { text: "" };
    },
    footer: (currentPage) => {
      if (currentPage === 1) {
        return { text: "" };
      }

      if (
        activeMetrics.frontStartPage !== null &&
        currentPage >= activeMetrics.frontStartPage &&
        (activeMetrics.bodyStartPage === null ||
          currentPage < activeMetrics.bodyStartPage)
      ) {
        const roman = toRoman(
          currentPage - activeMetrics.frontStartPage + 1,
          true
        );
        return {
          text: roman,
          alignment: "center",
          margin: [leftPt, 10, rightPt, 0],
          fontSize,
        };
      }

      if (
        activeMetrics.bodyStartPage !== null &&
        currentPage >= activeMetrics.bodyStartPage
      ) {
        const isBottomCenter =
          formatConfig.pageNumberMode === "bottom-center" ||
          activeMetrics.chapterStartPages.has(currentPage);
        if (isBottomCenter) {
          const arabic = String(currentPage - activeMetrics.bodyStartPage + 1);
          return {
            text: arabic,
            alignment: "center",
            margin: [leftPt, 10, rightPt, 0],
            fontSize,
          };
        }
      }

      return { text: "" };
    },
    content,
  };

  return { docDefinition, collectedMetrics };
}

export async function generatePdfWithMetrics(
  doc: PaperDocument
): Promise<{ pdfBytes: Uint8Array; metrics: LayoutMetrics }> {
  const pm = await getConfiguredPdfMake();

  // Pass 1: Measure exact physical pages of all Front Matter, Chapters, Sub-sections, and Bibliography
  const pass1 = buildPdfDefinition(doc);
  await pm.createPdf(pass1.docDefinition).getBuffer();

  // Pass 2: Render final PDF with accurate TOC page numbers & Roman/Arabic headers/footers
  const pass2 = buildPdfDefinition(doc, pass1.collectedMetrics);
  let buf = await pm.createPdf(pass2.docDefinition).getBuffer();
  let finalMetrics = pass1.collectedMetrics;

  // Guard: if Pass 2 shifted pagination (e.g. multi-page TOC growth), run a stabilizing Pass 3
  if (
    pass2.collectedMetrics.bodyStartPage !==
      pass1.collectedMetrics.bodyStartPage ||
    pass2.collectedMetrics.markerPages.get("MARKER_BIB") !==
      pass1.collectedMetrics.markerPages.get("MARKER_BIB")
  ) {
    const pass3 = buildPdfDefinition(doc, pass2.collectedMetrics);
    buf = await pm.createPdf(pass3.docDefinition).getBuffer();
    finalMetrics = pass2.collectedMetrics;
  }

  return {
    pdfBytes: new Uint8Array(buf),
    metrics: finalMetrics,
  };
}

export async function generatePdfUint8Array(
  doc: PaperDocument
): Promise<Uint8Array> {
  const { pdfBytes } = await generatePdfWithMetrics(doc);
  return pdfBytes;
}

export async function generatePdfBlob(doc: PaperDocument): Promise<Blob> {
  const bytes = await generatePdfUint8Array(doc);
  return new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
}

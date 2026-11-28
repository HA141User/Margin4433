import mammoth from "mammoth";
import { DEFAULT_FORMAT_CONFIG, normalizeListLevels } from "@/lib/presets";
import {
  RawInputBlock,
  classifyBlocksToPaper,
} from "@/lib/parser/textClassifier";
import { FormatConfig, PaperDocument, ParseReport } from "@/types/paper";

function serializeInlineNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent || "";
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return "";
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === "ul" || tag === "ol") {
    return "";
  }

  const inner = Array.from(el.childNodes).map(serializeInlineNode).join("");

  if (!inner.trim()) {
    if (tag === "br") return "\n";
    return inner;
  }

  if (tag === "strong" || tag === "b") {
    return inner
      .split("\n")
      .map((part) => (part.trim() ? `**${part.trim()}**` : ""))
      .join("\n");
  }
  if (tag === "em" || tag === "i") {
    return inner
      .split("\n")
      .map((part) => (part.trim() ? `*${part.trim()}*` : ""))
      .join("\n");
  }
  if (tag === "br") {
    return "\n";
  }
  return inner;
}

function extractNestedListItems(
  listEl: Element,
  depth: number,
  items: string[],
  levels: number[]
) {
  const clampedDepth = Math.min(2, depth);
  listEl.querySelectorAll(":scope > li").forEach((li) => {
    const txt = serializeInlineNode(li).replace(/\n+/g, " ").trim();
    if (txt) {
      items.push(txt);
      levels.push(clampedDepth);
    }
    li.querySelectorAll(":scope > ul, :scope > ol").forEach((nested) => {
      extractNestedListItems(nested, depth + 1, items, levels);
    });
  });
}

function htmlToInputBlocks(html: string): RawInputBlock[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const blocks: RawInputBlock[] = [];

  const pushSplitParagraphs = (
    rawText: string,
    kind: "heading1" | "heading2" | "heading3" | "paragraph"
  ) => {
    const lines = rawText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines) {
      const normalized =
        kind !== "paragraph"
          ? line.replace(/^\*\*(.+)\*\*$/, "$1")
          : line.replace(
              /^\*\*((?:BAB\s+[IVXLCDM\d]+|[A-Z]\.\s+.+|\d+\.\d+\s+.+|KATA\s+PENGANTAR|DAFTAR\s+ISI|DAFTAR\s+PUSTAKA).*)\*\*$/i,
              "$1"
            );
      blocks.push({ kind, text: normalized });
    }
  };

  const walkElement = (el: Element) => {
    const tag = el.tagName.toLowerCase();

    if (tag === "h1") {
      pushSplitParagraphs(serializeInlineNode(el), "heading1");
      return;
    }
    if (tag === "h2") {
      pushSplitParagraphs(serializeInlineNode(el), "heading2");
      return;
    }
    if (tag === "h3" || tag === "h4") {
      pushSplitParagraphs(serializeInlineNode(el), "heading3");
      return;
    }
    if (tag === "ul" || tag === "ol") {
      const items: string[] = [];
      const levels: number[] = [];
      extractNestedListItems(el, 0, items, levels);
      if (items.length > 0) {
        blocks.push({
          kind: "list",
          ordered: tag === "ol",
          items,
          levels: normalizeListLevels(items.length, levels),
        });
      }
      return;
    }
    if (tag === "table") {
      const allRows: string[][] = [];
      const trElements = Array.from(el.querySelectorAll("tr"));
      let firstRowHasExplicitHeader = false;

      trElements.forEach((tr, rowIdx) => {
        const rowCells: string[] = [];
        const cells = tr.querySelectorAll("th, td");
        if (
          rowIdx === 0 &&
          (tr.parentElement?.tagName.toLowerCase() === "thead" ||
            tr.querySelector("th") !== null)
        ) {
          firstRowHasExplicitHeader = true;
        }
        cells.forEach((cell) => {
          rowCells.push(serializeInlineNode(cell).replace(/\n+/g, " ").trim());
        });
        if (rowCells.some(Boolean)) {
          allRows.push(rowCells);
        }
      });

      if (allRows.length > 0) {
        const isTwoColMetadata =
          allRows.every((r) => r.length <= 3) &&
          allRows.some((r) =>
            /^(nama|nim|mata\s*kuliah|dosen|kelas|prodi|jurusan)/i.test(
              r[0] || ""
            )
          );
        if (isTwoColMetadata) {
          for (const r of allRows) {
            const joined = r
              .map((c) => c.replace(/^:\s*/, "").trim())
              .filter(Boolean)
              .join(": ");
            if (joined) blocks.push({ kind: "paragraph", text: joined });
          }
        } else {
          const maxCols = Math.max(...allRows.map((r) => r.length), 1);
          const paddedRows = allRows.map((r) =>
            Array.from({ length: maxCols }, (_, i) => r[i] || "")
          );
          if (firstRowHasExplicitHeader) {
            blocks.push({
              kind: "table",
              hasHeader: true,
              headers: paddedRows[0],
              rows: paddedRows.slice(1),
            });
          } else {
            blocks.push({
              kind: "table",
              hasHeader: false,
              headers: [],
              rows: paddedRows,
            });
          }
        }
      }
      return;
    }
    if (tag === "img") {
      const src = el.getAttribute("src");
      if (src && src.startsWith("data:image/")) {
        blocks.push({
          kind: "image",
          dataUrl: src,
          caption: el.getAttribute("alt") || undefined,
        });
      }
      return;
    }
    if (tag === "p") {
      const anchors = el.querySelectorAll("a[href^='#']");
      if (
        anchors.length > 0 &&
        (el.textContent || "").trim() ===
          Array.from(anchors)
            .map((a) => a.textContent || "")
            .join("")
            .trim()
      ) {
        return;
      }

      const imgs = el.querySelectorAll("img");
      imgs.forEach((img) => {
        const src = img.getAttribute("src");
        if (src && src.startsWith("data:image/")) {
          blocks.push({
            kind: "image",
            dataUrl: src,
            caption: img.getAttribute("alt") || undefined,
          });
        }
      });
      const text = serializeInlineNode(el);
      if (text.trim()) {
        pushSplitParagraphs(text, "paragraph");
      }
      return;
    }

    Array.from(el.children).forEach(walkElement);
  };

  Array.from(doc.body.children).forEach(walkElement);
  return blocks;
}

export async function parseDocxBufferToPaper(
  arrayBuffer: ArrayBuffer,
  baseFormatConfig: FormatConfig = DEFAULT_FORMAT_CONFIG
): Promise<{ paper: PaperDocument; report: ParseReport }> {
  const isNodeBufferNeeded =
    typeof window === "undefined" || typeof Buffer !== "undefined";

  const input = isNodeBufferNeeded
    ? { arrayBuffer, buffer: Buffer.from(arrayBuffer) }
    : { arrayBuffer };

  const result = await mammoth.convertToHtml(input);
  const blocks = htmlToInputBlocks(result.value);
  return classifyBlocksToPaper(blocks, baseFormatConfig);
}

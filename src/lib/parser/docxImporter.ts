import mammoth from "mammoth";
import { DEFAULT_FORMAT_CONFIG } from "@/lib/presets";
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
      // Strip outer bold markers if the whole heading/line was bolded in Word
      const normalized =
        kind !== "paragraph"
          ? line.replace(/^\*\*(.+)\*\*$/, "$1")
          : line.replace(/^\*\*((?:BAB\s+[IVXLCDM\d]+|[A-Z]\.\s+.+|\d+\.\d+\s+.+|KATA\s+PENGANTAR|DAFTAR\s+ISI|DAFTAR\s+PUSTAKA).*)\*\*$/i, "$1");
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
      el.querySelectorAll(":scope > li").forEach((li) => {
        const txt = serializeInlineNode(li).replace(/\n+/g, " ").trim();
        if (txt) items.push(txt);
      });
      if (items.length > 0) {
        blocks.push({
          kind: "list",
          ordered: tag === "ol",
          items,
        });
      }
      return;
    }
    if (tag === "table") {
      const allRows: string[][] = [];
      el.querySelectorAll("tr").forEach((tr) => {
        const rowCells: string[] = [];
        tr.querySelectorAll("th, td").forEach((cell) => {
          rowCells.push(serializeInlineNode(cell).replace(/\n+/g, " ").trim());
        });
        if (rowCells.some(Boolean)) {
          allRows.push(rowCells);
        }
      });
      if (allRows.length > 0) {
        // Check if this is actually a 2-column cover metadata table (e.g., "Nama | : Andi")
        const isTwoColMetadata =
          allRows.every((r) => r.length <= 3) &&
          allRows.some((r) =>
            /^(nama|nim|mata\s*kuliah|dosen|kelas|prodi|jurusan)/i.test(r[0] || "")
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
          blocks.push({
            kind: "table",
            headers: allRows[0],
            rows: allRows.slice(1),
          });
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
      // Skip Word Table of Contents internal anchor paragraphs (<p><a href="#_Toc...">...</a></p>)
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
  // Mammoth accepts { arrayBuffer } in browser and { buffer } in Node.js
  const isNodeBufferNeeded =
    typeof window === "undefined" ||
    typeof Buffer !== "undefined";

  const input = isNodeBufferNeeded
    ? { arrayBuffer, buffer: Buffer.from(arrayBuffer) }
    : { arrayBuffer };

  const result = await mammoth.convertToHtml(input);
  const blocks = htmlToInputBlocks(result.value);
  return classifyBlocksToPaper(blocks, baseFormatConfig);
}

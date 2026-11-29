import { beforeAll, describe, expect, it, vi } from "vitest";
import fs from "fs";
import path from "path";
import JSZip from "jszip";
import {
  SAMPLE_MESSY_RAW_TEXT,
  createBlankPaper,
  createDefaultPaper,
  isPaperSubstantiallyEmpty,
  sanitizeLoadedPaper,
} from "@/lib/samplePaper";
import { computeListMarkers, createId, parseInlineRuns } from "@/lib/presets";
import { parseRawTextToPaper } from "@/lib/parser/textClassifier";
import { parseDocxBufferToPaper } from "@/lib/parser/docxImporter";
import { generateDocxUint8Array } from "@/lib/exporters/docxExporter";
import {
  buildPdfDefinition,
  formatLogicalPageNum,
  generatePdfWithMetrics,
} from "@/lib/exporters/pdfExporter";

beforeAll(() => {
  const originalFetch = globalThis.fetch;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === "string" ? input : input.toString();
    if (urlStr.startsWith("/fonts/")) {
      const filePath = path.join(process.cwd(), "public", urlStr);
      const buf = fs.readFileSync(filePath);
      return new Response(buf, { status: 200 });
    }
    return originalFetch(input, init);
  });
});

/** Creates a minimal valid PNG header data URL with arbitrary width & height for testing */
function makeSyntheticPngDataUrl(width: number, height: number): string {
  // Minimal valid 1-pixel PNG bytes whose IHDR width/height bytes we set explicitly
  const basePng = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64"
  );
  const copy = Buffer.from(basePng);
  copy.writeUInt32BE(width, 16);
  copy.writeUInt32BE(height, 20);
  return `data:image/png;base64,${copy.toString("base64")}`;
}

describe("AutoMakalah — Full Pipeline & Regression Suite", () => {
  it("classifies messy raw Indonesian paper text into Cover, Kata Pengantar, Chapters, Sub-sections, and Daftar Pustaka", () => {
    const { paper, report } = parseRawTextToPaper(SAMPLE_MESSY_RAW_TEXT);

    expect(paper.cover.title).toContain("DAMPAK MEDIA SOSIAL");
    expect(paper.cover.courseName).toBe("Sosiologi Komunikasi");
    expect(paper.cover.lecturerName).toContain("Ratna Sari");
    expect(paper.cover.authors).toHaveLength(2);
    expect(paper.cover.authors[0]).toMatchObject({
      name: "Rizky Ramadhan",
      nim: "220405019",
    });
    expect(paper.cover.university).toBe("UNIVERSITAS MERDEKA JAYA");
    expect(paper.cover.city).toBe("BANDUNG");
    expect(paper.cover.year).toBe("2026");

    expect(report.hasKataPengantar).toBe(true);
    expect(paper.chapters).toHaveLength(3);
    expect(paper.chapters[0].title).toBe("PENDAHULUAN");
    expect(paper.chapters[1].title).toBe("PEMBAHASAN");
    expect(paper.chapters[2].title).toBe("PENUTUP");
    expect(paper.bibliography.items).toHaveLength(3);
  });

  it("BUG-07: separates City from Authors when cover omits university/faculty labels", () => {
    const raw = `MAKALAH
JUDUL UJI
Disusun Oleh:
Andi Pratama
Siti Aminah
Bandung
2026

BAB I PENDAHULUAN
A. Latar Belakang
Paragraf isi.`;

    const { paper } = parseRawTextToPaper(raw);
    expect(paper.cover.authors.map((a) => a.name)).toEqual([
      "Andi Pratama",
      "Siti Aminah",
    ]);
    expect(paper.cover.city).toBe("BANDUNG");
    expect(paper.cover.year).toBe("2026");
    expect(paper.frontMatter.signatureCityDate).toBe("Bandung, 2026");
  });

  it("BUG-08 & BUG-09: handles standalone BAB I defaults, numbered level-1 headings, and classic A. -> 1. child sub-sections", () => {
    const raw1 = `JUDUL UJI
BAB I
A. Latar Belakang
1. Pengertian Umum
Isi pengertian umum.
2. Ruang Lingkup
Isi ruang lingkup.`;

    const res1 = parseRawTextToPaper(raw1);
    expect(res1.paper.chapters[0].title).toBe("PENDAHULUAN");
    expect(res1.paper.chapters[0].sections[0].title).toBe("Latar Belakang");
    expect(
      res1.paper.chapters[0].sections[0].children.map((c) => c.title)
    ).toEqual(["Pengertian Umum", "Ruang Lingkup"]);

    const raw2 = `JUDUL UJI
BAB I
1. Latar Belakang
Isi latar belakang.`;
    const res2 = parseRawTextToPaper(raw2);
    expect(res2.paper.chapters[0].title).toBe("PENDAHULUAN");
    expect(res2.paper.chapters[0].sections[0].title).toBe("Latar Belakang");
  });

  it("handles standalone 'Kesimpulan' and 'Saran' even if user forgot 'BAB III PENUTUP'", () => {
    const raw = `JUDUL UJI COBA
BAB I PENDAHULUAN
A. Latar Belakang
Ini adalah paragraf latar belakang penelitian.
BAB II PEMBAHASAN
A. Analisis
Ini adalah pembahasan materi utama.
Kesimpulan
Hasil kajian membuktikan bahwa format otomatis menghemat waktu mahasiswa.
Saran
Perlu sosialisasi penggunaan aplikasi.
Daftar Pustaka
Santoso, B. (2025). Metodologi Penulisan Ilmiah. Jakarta: Penerbit Kampus.`;

    const { paper } = parseRawTextToPaper(raw);
    expect(paper.chapters).toHaveLength(3);
    expect(paper.chapters[2].title).toBe("PENUTUP");
    expect(paper.chapters[2].sections.map((s) => s.title)).toEqual([
      "Kesimpulan",
      "Saran",
    ]);
  });

  it("BUG-01: accurately records Roman & Arabic page numbers in 2-pass PDF TOC, headers, and footers", async () => {
    const paper = createDefaultPaper();
    // Add long paragraphs in BAB I so BAB I spans >1 page to verify continuation top-right header too
    for (let i = 0; i < 14; i++) {
      paper.chapters[0].sections[0].blocks.push({
        id: createId("p"),
        type: "paragraph",
        text: "Paragraf tambahan panjang untuk memastikan bab pertama melintasi lebih dari satu halaman fisik sehingga posisi nomor halaman kanan atas pada halaman kelanjutan bab ikut teruji secara menyeluruh dalam pipeline PDF.",
        indent: true,
      });
    }

    const { pdfBytes, metrics } = await generatePdfWithMetrics(paper);
    expect(pdfBytes.byteLength).toBeGreaterThan(10000);
    expect(new TextDecoder().decode(pdfBytes.slice(0, 5))).toBe("%PDF-");

    // Verify Pass-1 captured every top-level marker (none skipped by pageBreak)
    expect(metrics.frontStartPage).toBe(2);
    expect(metrics.markerPages.get("MARKER_KP")).toBe(2);
    expect(metrics.markerPages.get("MARKER_DI")).toBe(3);
    expect(metrics.bodyStartPage).toBe(4);
    expect(metrics.markerPages.get("MARKER_CH_0")).toBe(4);
    expect(metrics.markerPages.get("MARKER_CH_1")).toBeGreaterThan(4);
    expect(metrics.markerPages.get("MARKER_BIB")).toBeDefined();

    // Verify logical page strings for TOC
    expect(formatLogicalPageNum(metrics.markerPages.get("MARKER_KP"), metrics)).toBe("i");
    expect(formatLogicalPageNum(metrics.markerPages.get("MARKER_DI"), metrics)).toBe("ii");
    expect(formatLogicalPageNum(metrics.markerPages.get("MARKER_CH_0"), metrics)).toBe("1");

    // Verify Pass-2 header/footer callbacks return exact Roman & Arabic strings
    const pass2 = buildPdfDefinition(paper, metrics);
    const footerFn = pass2.docDefinition.footer as (
      currentPage: number,
      pageCount: number
    ) => { text?: string };
    const headerFn = pass2.docDefinition.header as (
      currentPage: number,
      pageCount: number
    ) => { text?: string };

    expect(footerFn(1, 10).text).toBe(""); // Cover: no page number
    expect(footerFn(2, 10).text).toBe("i"); // Kata Pengantar: i
    expect(footerFn(3, 10).text).toBe("ii"); // Daftar Isi: ii
    expect(footerFn(4, 10).text).toBe("1"); // BAB I start: bottom-center 1
    expect(headerFn(4, 10).text).toBe(""); // BAB I start: top-right empty
    expect(headerFn(5, 10).text).toBe("2"); // BAB I continuation: top-right 2
    expect(footerFn(5, 10).text).toBe(""); // BAB I continuation: bottom empty
  });

  it("BUG-02, BUG-03 & Multi-level Lists: restarts ordered list numbering, preserves image/logo aspect ratio, and emits nested ilvl in DOCX", async () => {
    const paper = createDefaultPaper();
    // Wide 2:1 logo (200x100) -> should fit 130x65 inside 130x130 box
    paper.cover.logoDataUrl = makeSyntheticPngDataUrl(200, 100);
    // Multi-level list in Rumusan Masalah
    paper.chapters[0].sections[1].blocks = [
      {
        id: createId("list"),
        type: "list",
        ordered: true,
        items: ["Poin Utama", "Sub Poin A", "Anak Sub Poin i"],
        levels: [0, 1, 2],
      },
      // Square 1:1 image (400x400)
      {
        id: createId("img"),
        type: "image",
        dataUrl: makeSyntheticPngDataUrl(400, 400),
        widthCm: 8,
      },
    ];

    const docxBytes = await generateDocxUint8Array(paper);
    const zip = await JSZip.loadAsync(docxBytes);
    const docXml = (await zip.file("word/document.xml")?.async("string")) || "";

    // 1. Verify two separate ordered lists (Rumusan Masalah & Tujuan Penulisan) use distinct numId values
    const numIdMatches = Array.from(
      docXml.matchAll(/<w:numId w:val="(\d+)"\/>/g)
    ).map((m) => m[1]);
    const uniqueNumIds = new Set(numIdMatches);
    expect(uniqueNumIds.size).toBeGreaterThanOrEqual(2);

    // 2. Verify nested list levels 0, 1, 2 are emitted
    expect(docXml).toContain('<w:ilvl w:val="0"/>');
    expect(docXml).toContain('<w:ilvl w:val="1"/>');
    expect(docXml).toContain('<w:ilvl w:val="2"/>');

    // 3. Verify image extents preserve 2:1 (logo) and 1:1 (square body image) aspect ratios
    const extents = Array.from(
      docXml.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"\/>/g)
    ).map((m) => ({ cx: Number(m[1]), cy: Number(m[2]) }));
    expect(extents.length).toBeGreaterThanOrEqual(2);
    // Logo 2:1
    expect(extents[0].cx / extents[0].cy).toBeCloseTo(2.0, 1);
    // Body square image 1:1
    expect(extents[1].cx).toBe(extents[1].cy);

    // 4. Round-trip import preserves chapters & bibliography
    const ab = docxBytes.buffer.slice(
      docxBytes.byteOffset,
      docxBytes.byteOffset + docxBytes.byteLength
    ) as ArrayBuffer;
    const imported = await parseDocxBufferToPaper(ab);
    expect(imported.paper.chapters.length).toBe(3);
    expect(imported.paper.bibliography.items.length).toBe(3);
  });

  it("BUG-04 & Draft Sanitizer: detects content across Kata Pengantar, tables, lists, nested subsections, and bibliography", () => {
    const blank = createBlankPaper();
    expect(isPaperSubstantiallyEmpty(blank)).toBe(true);

    const withKp = createBlankPaper();
    withKp.frontMatter.kataPengantarBlocks = [
      { id: "p1", type: "paragraph", text: "Puji syukur", indent: true },
    ];
    expect(isPaperSubstantiallyEmpty(withKp)).toBe(false);

    const withTable = createBlankPaper();
    withTable.chapters[0].sections[0].blocks = [
      { id: "t1", type: "table", headers: ["A"], rows: [["1"]] },
    ];
    expect(isPaperSubstantiallyEmpty(withTable)).toBe(false);

    const withBib = createBlankPaper();
    withBib.bibliography.items = [{ id: "b1", text: "Santoso (2025)." }];
    expect(isPaperSubstantiallyEmpty(withBib)).toBe(false);

    const withChildSub = createBlankPaper();
    withChildSub.chapters[0].sections[0].children = [
      {
        id: "sub1",
        title: "Sub",
        blocks: [{ id: "p2", type: "paragraph", text: "Isi sub", indent: true }],
        children: [],
      },
    ];
    expect(isPaperSubstantiallyEmpty(withChildSub)).toBe(false);

    // Legacy partial draft missing formatConfig & bibliography should sanitize cleanly
    const partial = sanitizeLoadedPaper({
      cover: { title: "Uji Draft Lama" },
      chapters: [],
    });
    expect(partial).not.toBeNull();
    expect(partial?.cover.title).toBe("Uji Draft Lama");
    expect(partial?.formatConfig.marginsCm.left).toBe(4);
    expect(partial?.chapters.length).toBeGreaterThan(0);
  });

  it("BUG-12 & Nested List Markers: preserves literal spaced asterisks and computes 1. -> a. -> i. markers", () => {
    expect(parseInlineRuns("a * b * c")).toEqual([{ text: "a * b * c" }]);
    expect(parseInlineRuns("**a*b**")).toEqual([{ text: "a*b", bold: true }]);
    expect(parseInlineRuns("istilah *Artificial Intelligence* modern")).toEqual([
      { text: "istilah " },
      { text: "Artificial Intelligence", italic: true },
      { text: " modern" },
    ]);

    const { markers } = computeListMarkers(true, 5, [0, 1, 1, 2, 0]);
    expect(markers).toEqual(["1.", "a.", "b.", "i.", "2."]);
  });

  it("cleanly exports a blank skeleton paper to both .docx and .pdf without errors", async () => {
    const blank = createBlankPaper();
    const docxBytes = await generateDocxUint8Array(blank);
    const { pdfBytes } = await generatePdfWithMetrics(blank);

    expect(docxBytes.byteLength).toBeGreaterThan(2000);
    expect(new TextDecoder().decode(pdfBytes.slice(0, 5))).toBe("%PDF-");
  });

  it("AUD-01/AUD-02: emits aligned TOC1-TOC3 right tab stops, outlineLvl on Headings, and no direct run formatting on DOCX headings", async () => {
    const paper = createDefaultPaper();
    // Default 4-4-3-3 margins on A4 (21cm): printable width = 14cm -> 7937 twips
    const docxBytes = await generateDocxUint8Array(paper);
    const zip = await JSZip.loadAsync(docxBytes);
    const stylesXml = (await zip.file("word/styles.xml")?.async("string")) || "";
    const docXml = (await zip.file("word/document.xml")?.async("string")) || "";

    // Verify Heading1-3 preserve outlineLevel
    const h1Style = stylesXml.match(/<w:style[^>]*w:styleId="Heading1"[^>]*>.*?<\/w:style>/)?.[0] || "";
    const h2Style = stylesXml.match(/<w:style[^>]*w:styleId="Heading2"[^>]*>.*?<\/w:style>/)?.[0] || "";
    const h3Style = stylesXml.match(/<w:style[^>]*w:styleId="Heading3"[^>]*>.*?<\/w:style>/)?.[0] || "";
    expect(h1Style).toContain('<w:outlineLvl w:val="0"/>');
    expect(h2Style).toContain('<w:outlineLvl w:val="1"/>');
    expect(h3Style).toContain('<w:outlineLvl w:val="2"/>');

    // Verify TOC1, TOC2, TOC3 all share the exact same right dot-leader tab stop (7937 twips)
    for (const tocId of ["TOC1", "TOC2", "TOC3"]) {
      const tocStyle = stylesXml.match(new RegExp(`<w:style[^>]*w:styleId="${tocId}"[^>]*>.*?<\\/w:style>`))?.[0] || "";
      expect(tocStyle).toContain('<w:tab w:val="right" w:pos="7937" w:leader="dot"/>');
      expect(tocStyle).toContain('<w:jc w:val="left"/>');
    }

    // Verify Heading1 paragraphs in document.xml do NOT leak direct <w:sz> / <w:b> run overrides
    const heading1Paras = Array.from(
      docXml.matchAll(/<w:p><w:pPr><w:pStyle w:val="Heading1"\/>.*?<\/w:p>/g)
    ).map((m) => m[0]);
    expect(heading1Paras.length).toBeGreaterThanOrEqual(5);
    for (const pXml of heading1Paras) {
      expect(pXml).not.toContain("<w:sz ");
      expect(pXml).not.toContain("<w:b/>");
    }

    // Verify dynamic tab stop adapts to 3-3-3-3 margins (15cm -> 8504 twips)
    const paper3333 = createDefaultPaper();
    paper3333.formatConfig.marginsCm = { left: 3, top: 3, right: 3, bottom: 3 };
    const zip3333 = await JSZip.loadAsync(await generateDocxUint8Array(paper3333));
    const styles3333 = (await zip3333.file("word/styles.xml")?.async("string")) || "";
    expect(styles3333).toContain('<w:tab w:val="right" w:pos="8504" w:leader="dot"/>');
  });

  it("AUD-03: builds aligned 3-column dot-leader PDF TOC rows with bottom vertical alignment for wrapped titles", async () => {
    const paper = createDefaultPaper();
    paper.chapters[0].sections[0].title =
      "Latar Belakang Permasalahan yang Sangat Panjang Sehingga Membungkus Menjadi Dua Baris pada Halaman A4";

    const { pdfBytes, metrics } = await generatePdfWithMetrics(paper);
    expect(pdfBytes.byteLength).toBeGreaterThan(10000);
    expect(metrics.markerPages.get("MARKER_BIB")).toBeDefined();

    const { docDefinition } = buildPdfDefinition(paper, metrics);
    const contentArr = docDefinition.content as unknown as Array<
      Record<string, unknown>
    >;
    const tocTables = contentArr.filter(
      (node) =>
        node &&
        typeof node === "object" &&
        "table" in node &&
        Array.isArray((node.table as { widths?: unknown[] }).widths) &&
        (node.table as { widths?: unknown[] }).widths?.[2] === 30
    );

    // KATA PENGANTAR + DAFTAR ISI + 3 BAB + 8 sub-bab + DAFTAR PUSTAKA = 14 entries
    expect(tocTables.length).toBe(14);
    const bibRow = tocTables[tocTables.length - 1].table as {
      body: Array<Array<Record<string, unknown>>>;
    };
    expect(bibRow.body[0][0].text).toBe("DAFTAR PUSTAKA");
    expect(bibRow.body[0][2].alignment).toBe("right");
    expect(bibRow.body[0][2].verticalAlignment).toBe("bottom");
    expect(bibRow.body[0][2].text).toBe(
      formatLogicalPageNum(metrics.markerPages.get("MARKER_BIB"), metrics)
    );
  });
});

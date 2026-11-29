import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import {
  SAMPLE_MESSY_RAW_TEXT,
  createBlankPaper,
  createDefaultPaper,
  isPaperSubstantiallyEmpty,
  sanitizeLoadedPaper,
} from "@/lib/samplePaper";
import {
  computeListMarkers,
  createId,
  parseInlineRuns,
  sortBibliographyItems,
} from "@/lib/presets";
import {
  classifyBlocksToPaper,
  formatSignatureCityDate,
  normalizeAcademicPunctuation,
  parseRawTextToPaper,
  toAcademicTitleCase,
} from "@/lib/parser/textClassifier";
import { parseDocxBufferToPaper } from "@/lib/parser/docxImporter";
import { generateDocxUint8Array } from "@/lib/exporters/docxExporter";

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

  it("BUG-01: configures multi-section OOXML Roman & Arabic page numbering with titlePg in DOCX", async () => {
    const paper = createDefaultPaper();
    const docxBytes = await generateDocxUint8Array(paper);
    const zip = await JSZip.loadAsync(docxBytes);
    const docXml = (await zip.file("word/document.xml")?.async("string")) || "";

    const sectPrs = Array.from(
      docXml.matchAll(/<w:sectPr>.*?<\/w:sectPr>/g)
    ).map((m) => m[0]);

    // Cover + Front Matter + 3 Chapters + Bibliography = 6 OOXML sections
    expect(sectPrs).toHaveLength(6);
    // Section 1 (Cover): no page numbering start
    expect(sectPrs[0]).not.toContain("lowerRoman");
    // Section 2 (Front Matter): lowerRoman starting at 1
    expect(sectPrs[1]).toContain('<w:pgNumType w:start="1" w:fmt="lowerRoman"/>');
    // Section 3 (BAB I): decimal starting at 1 + titlePg (Different First Page)
    expect(sectPrs[2]).toContain('<w:pgNumType w:start="1" w:fmt="decimal"/>');
    expect(sectPrs[2]).toContain("<w:titlePg/>");
    // Section 6 (Daftar Pustaka): continues decimal + titlePg
    expect(sectPrs[5]).toContain('<w:pgNumType w:fmt="decimal"/>');
    expect(sectPrs[5]).toContain("<w:titlePg/>");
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

  it("cleanly exports a blank skeleton paper to .docx without errors", async () => {
    const blank = createBlankPaper();
    const docxBytes = await generateDocxUint8Array(blank);
    expect(docxBytes.byteLength).toBeGreaterThan(2000);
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

  it("AUD-04/05/06/07: cleanly normalizes makalah_acak_testing.docx blocks (italic author, manual mixed lists, Title Case sub-bab, PUEBI spacing)", () => {
    // Simulates the exact RawInputBlock[] produced by mammoth from makalah_acak_testing.docx
    const simulatedDocxBlocks = [
      { kind: "paragraph" as const, text: "makalah" },
      {
        kind: "paragraph" as const,
        text: "DAMPAK PENGGUNAAN KECERDASAN BUATAN (AI) DALAM DUNIA PENDIDIKAN TINGGI",
      },
      { kind: "paragraph" as const, text: "Disusun Oleh :" },
      { kind: "paragraph" as const, text: "Budi Santoso (202401001)" },
      { kind: "paragraph" as const, text: "*siti aminah ( 202401002 )*" },
      { kind: "paragraph" as const, text: "Andi Pratama (202401003)" },
      { kind: "paragraph" as const, text: "JURUSAN TEKNIK INFORMATIKA" },
      { kind: "paragraph" as const, text: "fakultas ilmu komputer" },
      { kind: "paragraph" as const, text: "UNIVERSITAS NUSANTARA" },
      { kind: "paragraph" as const, text: "2026" },
      { kind: "paragraph" as const, text: "kata pengantar" },
      {
        kind: "paragraph" as const,
        text: "Puji syukur kami panjatkan kehadirat Tuhan Yang Maha Esa karena atas rahmat-Nya makalah ini dapat diselesaikan dengan baik.Makalah ini disusun untuk memenuhi tugas mata kuliah Pengantar Teknologi Informasi.   Kami menyadari bahwa makalah ini masih jauh dari kata sempurna , oleh karena itu kritik dan saran yang membangun sangat kami harapkan.",
      },
      { kind: "paragraph" as const, text: "bab 1" },
      { kind: "paragraph" as const, text: "PENDAHULUAN" },
      { kind: "paragraph" as const, text: "1.1 latar belakang" },
      {
        kind: "paragraph" as const,
        text: "Perkembangan teknologi informasi saat ini berlangsung sangat cepat.Salah satu teknologi yang sedang berkembang pesat adalah Kecerdasan Buatan atau Artificial Intelligence (AI).",
      },
      { kind: "paragraph" as const, text: "1.2.  Rumusan Masalah" },
      {
        kind: "paragraph" as const,
        text: "Berdasarkan latar belakang diatas, maka rumusan masalah dalam makalah ini adalah:",
      },
      {
        kind: "paragraph" as const,
        text: "1. Apa yang dimaksud dengan Kecerdasan Buatan (AI)?",
      },
      {
        kind: "paragraph" as const,
        text: "2) Bagaimana dampak positif penggunaan AI bagi mahasiswa ?",
      },
      {
        kind: "paragraph" as const,
        text: "- Apa saja tantangan etika yang muncul akibat penggunaan AI di kampus?",
      },
      { kind: "paragraph" as const, text: "1.3 tujuan penulisan" },
      {
        kind: "paragraph" as const,
        text: "a. Untuk mengetahui definisi dasar dari kecerdasan buatan.",
      },
      {
        kind: "paragraph" as const,
        text: "b. untuk menganalisis manfaat AI dalam proses pembelajaran.",
      },
      {
        kind: "paragraph" as const,
        text: "c.  Untuk mengidentifikasi risiko serta batasan etika penggunaan AI.",
      },
      { kind: "paragraph" as const, text: "BAB II PEMBAHASAN" },
      { kind: "paragraph" as const, text: "2.1 Pengertian Kecerdasan Buatan" },
      {
        kind: "paragraph" as const,
        text: "Kecerdasan buatan adalah simulasi kecerdasan manusia.Menurut Russell dan Norvig (2021) , AI berfokus pada agen rasional.",
      },
      {
        kind: "paragraph" as const,
        text: "A. Dampak Positif AI di Pendidikan Tinggi",
      },
      {
        kind: "paragraph" as const,
        text: "* Personalisasi Pembelajaran: AI menyesuaikan materi.",
      },
      {
        kind: "paragraph" as const,
        text: "- Efisiensi Riset : Membantu merangkum jurnal ilmiah.",
      },
      {
        kind: "paragraph" as const,
        text: "•   Asisten Penulisan: Membantu memeriksa tata bahasa.",
      },
      { kind: "paragraph" as const, text: "bab III" },
      { kind: "paragraph" as const, text: "penutup" },
      { kind: "paragraph" as const, text: "3.1 kesimpulan" },
      { kind: "paragraph" as const, text: "Kesimpulan makalah ini." },
    ];

    const { paper } = classifyBlocksToPaper(simulatedDocxBlocks);

    // 1. AUD-04: Italic author parsed into clean Title Case name + NIM without raw asterisks
    expect(paper.cover.authors.map((a) => ({ name: a.name, nim: a.nim }))).toEqual([
      { name: "Budi Santoso", nim: "202401001" },
      { name: "Siti Aminah", nim: "202401002" },
      { name: "Andi Pratama", nim: "202401003" },
    ]);

    // 2. AUD-06: Sub-section titles normalized to Indonesian Title Case
    expect(paper.chapters[0].sections.map((s) => s.title)).toEqual([
      "Latar Belakang",
      "Rumusan Masalah",
      "Tujuan Penulisan",
    ]);
    expect(paper.chapters[1].sections.map((s) => s.title)).toEqual([
      "Pengertian Kecerdasan Buatan",
      "Dampak Positif AI di Pendidikan Tinggi",
    ]);
    expect(paper.chapters[2].sections.map((s) => s.title)).toEqual([
      "Kesimpulan",
    ]);

    // 3. AUD-05: Mixed manual lists in .docx converted into structured ListBlocks
    const rumusanList = paper.chapters[0].sections[1].blocks[1];
    expect(rumusanList.type).toBe("list");
    if (rumusanList.type === "list") {
      expect(rumusanList.ordered).toBe(true);
      expect(rumusanList.items).toEqual([
        "Apa yang dimaksud dengan Kecerdasan Buatan (AI)?",
        "Bagaimana dampak positif penggunaan AI bagi mahasiswa?",
        "Apa saja tantangan etika yang muncul akibat penggunaan AI di kampus?",
      ]);
    }

    const tujuanList = paper.chapters[0].sections[2].blocks[0];
    expect(tujuanList.type).toBe("list");
    if (tujuanList.type === "list") {
      expect(tujuanList.ordered).toBe(true);
      expect(tujuanList.items[1]).toBe(
        "Untuk menganalisis manfaat AI dalam proses pembelajaran."
      );
    }

    const dampakList = paper.chapters[1].sections[1].blocks[0];
    expect(dampakList.type).toBe("list");
    if (dampakList.type === "list") {
      expect(dampakList.ordered).toBe(false);
      expect(dampakList.items[1]).toBe(
        "Efisiensi Riset: Membantu merangkum jurnal ilmiah."
      );
    }

    // 4. AUD-07: PUEBI punctuation spacing fixed cleanly
    const kpPara = paper.frontMatter.kataPengantarBlocks[0];
    expect(kpPara.type === "paragraph" && kpPara.text).toContain(
      "dengan baik. Makalah ini"
    );
    expect(kpPara.type === "paragraph" && kpPara.text).toContain(
      "kata sempurna, oleh"
    );
    const bab2Para = paper.chapters[1].sections[0].blocks[0];
    expect(bab2Para.type === "paragraph" && bab2Para.text).toBe(
      "Kecerdasan buatan adalah simulasi kecerdasan manusia. Menurut Russell dan Norvig (2021), AI berfokus pada agen rasional."
    );
  });

  it("Safety Guards: protects degrees, URLs, emails, tech identifiers, ratios, and dense covers against over-correction or overflow", async () => {
    // 1. PUEBI normalizer never corrupts academic degrees, URLs, emails, versions, ratios, or decimals
    const tricky =
      "Menurut Dr. Budi Santoso, S.Kom., M.Kom., Ph.D. ( 2024 ) , aplikasi berbasis Next.js v16.4 dengan rasio 1 : 2 dan nilai 3,14 diunduh dari https://www.unesco.org/en/digital-education/artificial-intelligence atau info@kampus.ac.id pada file makalah.docx.Namun,hasilnya tetap presisi.";
    expect(normalizeAcademicPunctuation(tricky)).toBe(
      "Menurut Dr. Budi Santoso, S.Kom., M.Kom., Ph.D. (2024), aplikasi berbasis Next.js v16.4 dengan rasio 1 : 2 dan nilai 3,14 diunduh dari https://www.unesco.org/en/digital-education/artificial-intelligence atau info@kampus.ac.id pada file makalah.docx. Namun, hasilnya tetap presisi."
    );

    // 2. Title Case preserves technical casing (MySQL, Next.js, iOS, IoT, e-Learning) & tames ALL-CAPS
    expect(
      toAcademicTitleCase("implementasi MySQL dan Next.js pada perangkat iOS")
    ).toBe("Implementasi MySQL dan Next.js pada Perangkat iOS");
    expect(
      toAcademicTitleCase("PEMANFAATAN AI DAN IOT DI SEKTOR UMKM")
    ).toBe("Pemanfaatan AI dan IoT di Sektor UMKM");
    expect(toAcademicTitleCase("strategi e-learning di kampus")).toBe(
      "Strategi e-Learning di Kampus"
    );

    // 3. Adaptive DOCX Cover Page handles both normal and dense covers (logo + 8 authors) cleanly
    const normalPaper = createDefaultPaper();
    const normalDocx = await generateDocxUint8Array(normalPaper);
    expect(normalDocx.byteLength).toBeGreaterThan(5000);

    const densePaper = createDefaultPaper();
    densePaper.cover.logoDataUrl = makeSyntheticPngDataUrl(300, 300);
    densePaper.cover.authors = Array.from({ length: 8 }, (_, idx) => ({
      id: `a_${idx}`,
      name: `Mahasiswa Anggota Kelompok ${idx + 1}`,
      nim: `20240100${idx + 1}`,
    }));
    const denseDocx = await generateDocxUint8Array(densePaper);
    expect(denseDocx.byteLength).toBeGreaterThan(5000);
  });

  it("AUD-08/AUD-09: normalizes messy bibliography entries conservatively, sorts raw URLs last, left-aligns DOCX bibliography, and avoids fake Jakarta fallback", async () => {
    const raw = `MAKALAH
DAMPAK PENGGUNAAN KECERDASAN BUATAN (AI) DALAM DUNIA PENDIDIKAN TINGGI
Disusun Oleh:
Budi Santoso (202401001)
UNIVERSITAS NUSANTARA
2026

Kata Pengantar
Puji syukur kami panjatkan kehadirat Tuhan Yang Maha Esa.

BAB I PENDAHULUAN
1.1 latar belakang
Paragraf isi.

DAFTAR PUSTAKA
Russell, S., & Norvig, P. (2021). Artificial Intelligence: A Modern Approach (4th ed.). Pearson.
https://www.unesco.org/en/digital-education/artificial-intelligence diakses pada 10 november 2026
Setiawan, A. 2023. Transformasi Pendidikan di Era AI. jakarta: penerbit edukasi nusantara.
wijaya, r., & lestari, d. (2024). etika penggunaan generative ai di perguruan tinggi. jurnal teknologi pendidikan, 12(2), 45-58.`;

    const { paper, report } = parseRawTextToPaper(raw);

    // AUD-09: No fake "Jakarta, 2026" when city is absent on Cover
    expect(paper.cover.city).toBe("");
    expect(paper.frontMatter.signatureCityDate).toBe("2026");
    expect(formatSignatureCityDate("NUSANTARA", "2026")).toBe("Nusantara, 2026");
    expect(report.warnings.some((w) => w.includes("Kota penyusunan"))).toBe(true);
    expect(report.warnings.some((w) => w.includes("URL mentah"))).toBe(true);

    // AUD-08: Conservative normalization & sorting (author citations A-Z first, raw URLs last)
    const sorted = sortBibliographyItems(paper.bibliography.items, true).map(
      (i) => i.text
    );
    expect(sorted).toEqual([
      "Russell, S., & Norvig, P. (2021). Artificial Intelligence: A Modern Approach (4th ed.). Pearson.",
      "Setiawan, A. (2023). Transformasi Pendidikan di Era AI. Jakarta: Penerbit Edukasi Nusantara.",
      "Wijaya, R., & Lestari, D. (2024). Etika Penggunaan Generative AI di Perguruan Tinggi. Jurnal Teknologi Pendidikan, 12(2), 45-58.",
      "https://www.unesco.org/en/digital-education/artificial-intelligence diakses pada 10 November 2026",
    ]);

    // Verify DOCX bibliography paragraphs use left alignment (prevents stretched URL gaps)
    const docxBytes = await generateDocxUint8Array(paper);
    const zip = await JSZip.loadAsync(docxBytes);
    const docXml = (await zip.file("word/document.xml")?.async("string")) || "";
    const bibIdx = docXml.lastIndexOf("DAFTAR PUSTAKA");
    const bibSectionXml = docXml.slice(bibIdx);
    expect(bibSectionXml).toContain('<w:jc w:val="left"/>');
    expect(bibSectionXml).not.toContain('<w:jc w:val="both"/>');
  });
});

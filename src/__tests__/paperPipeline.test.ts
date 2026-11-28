import { beforeAll, describe, expect, it, vi } from "vitest";
import fs from "fs";
import path from "path";
import JSZip from "jszip";
import {
  SAMPLE_MESSY_RAW_TEXT,
  createBlankPaper,
  createDefaultPaper,
} from "@/lib/samplePaper";
import { parseRawTextToPaper } from "@/lib/parser/textClassifier";
import { parseDocxBufferToPaper } from "@/lib/parser/docxImporter";
import { generateDocxUint8Array } from "@/lib/exporters/docxExporter";
import { generatePdfUint8Array } from "@/lib/exporters/pdfExporter";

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

describe("Auto-Makalah Parser & Dual Exporters", () => {
  it("accurately classifies messy raw Indonesian paper text into Cover, Kata Pengantar, Chapters, Sub-sections, and Daftar Pustaka", () => {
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
    expect(paper.frontMatter.kataPengantarBlocks.length).toBeGreaterThanOrEqual(2);

    expect(paper.chapters).toHaveLength(3);
    expect(paper.chapters[0].title).toBe("PENDAHULUAN");
    expect(paper.chapters[0].sections.map((s) => s.title)).toEqual([
      "Latar Belakang",
      "Rumusan Masalah",
      "Tujuan",
    ]);

    // Two-line "Bab II\nPembahasan" properly merged
    expect(paper.chapters[1].title).toBe("PEMBAHASAN");
    expect(paper.chapters[1].sections).toHaveLength(2);

    expect(paper.chapters[2].title).toBe("PENUTUP");
    expect(paper.chapters[2].sections.map((s) => s.title)).toEqual([
      "Kesimpulan",
      "Saran",
    ]);

    expect(paper.bibliography.items).toHaveLength(3);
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

  it("generates a valid multi-section OOXML .docx with 4-4-3-3 margins, lowerRoman front matter, and round-trips through docxImporter", async () => {
    const paper = createDefaultPaper();
    const docxBytes = await generateDocxUint8Array(paper);
    expect(docxBytes.byteLength).toBeGreaterThan(3000);

    const zip = await JSZip.loadAsync(docxBytes);
    const docXml = await zip.file("word/document.xml")?.async("string");
    const settingsXml = await zip.file("word/settings.xml")?.async("string");

    expect(docXml).toBeDefined();
    expect(settingsXml).toContain("updateFields");

    // Verify 4cm (2268 twips) and 3cm (1701 twips) margins in word/document.xml
    expect(docXml).toContain('w:top="2268"');
    expect(docXml).toContain('w:left="2268"');
    expect(docXml).toContain('w:bottom="1701"');
    expect(docXml).toContain('w:right="1701"');

    // Verify lowerRoman and decimal page numbering formats
    expect(docXml).toContain("lowerRoman");
    expect(docXml).toContain("decimal");
    expect(docXml).toContain("titlePg");

    // Round-trip import test via mammoth + classifier
    const ab = docxBytes.buffer.slice(
      docxBytes.byteOffset,
      docxBytes.byteOffset + docxBytes.byteLength
    ) as ArrayBuffer;
    const imported = await parseDocxBufferToPaper(ab);
    expect(imported.paper.chapters.length).toBe(3);
    expect(imported.paper.bibliography.items.length).toBe(3);
  });

  it("generates a valid 2-pass A4 .pdf buffer with Tinos font", async () => {
    const paper = createDefaultPaper();
    const pdfBytes = await generatePdfUint8Array(paper);
    expect(pdfBytes.byteLength).toBeGreaterThan(10000);

    const header = new TextDecoder().decode(pdfBytes.slice(0, 5));
    expect(header).toBe("%PDF-");
  });

  it("cleanly exports a blank skeleton paper to both .docx and .pdf without errors", async () => {
    const blank = createBlankPaper();
    const docxBytes = await generateDocxUint8Array(blank);
    const pdfBytes = await generatePdfUint8Array(blank);

    expect(docxBytes.byteLength).toBeGreaterThan(2000);
    expect(new TextDecoder().decode(pdfBytes.slice(0, 5))).toBe("%PDF-");
  });
});

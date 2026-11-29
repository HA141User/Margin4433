"use client";

import React, { useRef, useState } from "react";
import {
  Plus,
  Trash2,
  Upload,
  X,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
} from "lucide-react";
import { BlockListEditor } from "@/components/BlockListEditor";
import { compressImageFileToDataUrl } from "@/lib/imageUtils";
import {
  formatSignatureCityDate,
  normalizeBibliographyEntry,
  toAcademicTitleCase,
} from "@/lib/parser/textClassifier";
import {
  createId,
  formatChapterLabel,
  formatSubSectionPrefix,
} from "@/lib/presets";
import {
  hasNonEmptyBlocks,
  hasNonEmptySubSection,
} from "@/lib/samplePaper";
import { ChapterNode, PaperDocument, SubSectionNode } from "@/types/paper";

export type SectionAnchorId =
  | "cover"
  | "kata-pengantar"
  | "daftar-isi"
  | `chapter-${string}`
  | "daftar-pustaka";

interface SectionEditorProps {
  paper: PaperDocument;
  activeAnchor: SectionAnchorId;
  onSelectAnchor: (anchor: SectionAnchorId) => void;
  onChangePaper: (next: PaperDocument) => void;
  isBlankBannerVisible?: boolean;
  onDismissBlankBanner?: () => void;
  onOpenImportModal?: () => void;
  onLoadSamplePaper?: () => void;
}

export function SectionEditor({
  paper,
  activeAnchor,
  onSelectAnchor,
  onChangePaper,
  isBlankBannerVisible,
  onDismissBlankBanner,
  onOpenImportModal,
  onLoadSamplePaper,
}: SectionEditorProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [bulkRefsText, setBulkRefsText] = useState("");

  const jumpToSection = (anchor: SectionAnchorId) => {
    onSelectAnchor(anchor);
    const el = scrollContainerRef.current?.querySelector(
      `[data-editor-anchor="${anchor}"]`
    );
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const compressedLogo = await compressImageFileToDataUrl(file, 600, 0.9);
      onChangePaper({
        ...paper,
        cover: { ...paper.cover, logoDataUrl: compressedLogo },
      });
    } catch {
      // Ignore canceled upload
    }
  };

  const { cover, frontMatter, chapters, bibliography } = paper;
  const updateCover = (patch: Partial<typeof cover>) => {
    const nextCover = { ...cover, ...patch };
    let nextFrontMatter = frontMatter;

    if (patch.city !== undefined || patch.year !== undefined) {
      const currentSig = frontMatter.signatureCityDate.trim();
      const prevAutoSig = formatSignatureCityDate(cover.city, cover.year);
      const legacyJakartaSig = `Jakarta, ${cover.year.trim()}`;

      if (
        !currentSig ||
        currentSig === prevAutoSig ||
        currentSig === cover.year.trim() ||
        (!cover.city.trim() && currentSig === legacyJakartaSig)
      ) {
        nextFrontMatter = {
          ...frontMatter,
          signatureCityDate: formatSignatureCityDate(
            nextCover.city,
            nextCover.year
          ),
        };
      } else if (patch.city !== undefined && currentSig.includes(",")) {
        const [sigCity, ...restDate] = currentSig.split(",");
        if (
          sigCity.trim().toLowerCase() === cover.city.trim().toLowerCase() &&
          nextCover.city.trim()
        ) {
          nextFrontMatter = {
            ...frontMatter,
            signatureCityDate: `${toAcademicTitleCase(
              nextCover.city
            )}, ${restDate.join(",").trim()}`,
          };
        }
      }
    }

    onChangePaper({
      ...paper,
      cover: nextCover,
      frontMatter: nextFrontMatter,
    });
  };

  const addChapter = () => {
    const newCh: ChapterNode = {
      id: createId("ch"),
      title: "PEMBAHASAN LANJUTAN",
      blocks: [],
      sections: [
        {
          id: createId("sec"),
          title: "Sub-Bab Pembahasan",
          blocks: [
            { id: createId("p"), type: "paragraph", text: "", indent: true },
          ],
          children: [],
        },
      ],
    };
    onChangePaper({ ...paper, chapters: [...chapters, newCh] });
    setTimeout(() => jumpToSection(`chapter-${newCh.id}`), 40);
  };

  const handleAddBulkRefs = () => {
    const lines = bulkRefsText
      .split("\n")
      .map((l) => normalizeBibliographyEntry(l).text)
      .filter(Boolean);
    if (lines.length === 0) return;
    const nonEmptyExisting = bibliography.items.filter(
      (i) => i.text.trim().length > 0
    );
    onChangePaper({
      ...paper,
      bibliography: {
        ...bibliography,
        includeDaftarPustaka: true,
        items: [
          ...nonEmptyExisting,
          ...lines.map((text) => ({ id: createId("bib"), text })),
        ],
      },
    });
    setBulkRefsText("");
  };

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Sticky Precision Section Navigation Strip */}
      <div className="flex h-9 shrink-0 items-center gap-1 overflow-x-auto border-b border-zinc-200 bg-zinc-50/95 px-4">
        <button
          type="button"
          onClick={() => jumpToSection("cover")}
          className={`shrink-0 rounded px-2 py-1 font-mono text-[11px] transition ${
            activeAnchor === "cover"
              ? "bg-zinc-900 font-medium text-white"
              : "text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900"
          }`}
        >
          Sampul
        </button>

        <button
          type="button"
          onClick={() => jumpToSection("kata-pengantar")}
          className={`shrink-0 rounded px-2 py-1 font-mono text-[11px] transition ${
            activeAnchor === "kata-pengantar"
              ? "bg-zinc-900 font-medium text-white"
              : !frontMatter.includeKataPengantar
                ? "text-zinc-400 line-through hover:bg-zinc-200/70"
                : "text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900"
          }`}
        >
          Pengantar
        </button>

        <button
          type="button"
          onClick={() => jumpToSection("daftar-isi")}
          className={`shrink-0 rounded px-2 py-1 font-mono text-[11px] transition ${
            activeAnchor === "daftar-isi"
              ? "bg-zinc-900 font-medium text-white"
              : !frontMatter.includeDaftarIsi
                ? "text-zinc-400 line-through hover:bg-zinc-200/70"
                : "text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900"
          }`}
        >
          Daftar Isi
        </button>

        <span className="mx-0.5 h-3.5 w-px shrink-0 bg-zinc-300" />

        {chapters.map((ch, idx) => {
          const anchor: SectionAnchorId = `chapter-${ch.id}`;
          const label = formatChapterLabel(
            idx,
            paper.formatConfig.chapterNumberType
          );
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => jumpToSection(anchor)}
              className={`shrink-0 rounded px-2 py-1 font-mono text-[11px] transition ${
                activeAnchor === anchor
                  ? "bg-zinc-900 font-medium text-white"
                  : "text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900"
              }`}
            >
              {label}
            </button>
          );
        })}

        <button
          type="button"
          onClick={addChapter}
          title="Tambah BAB baru"
          className="inline-flex shrink-0 items-center gap-0.5 rounded border border-dashed border-zinc-300 px-1.5 py-0.5 font-mono text-[11px] text-zinc-500 hover:border-zinc-500 hover:text-zinc-900"
        >
          <Plus className="h-3 w-3" /> Bab
        </button>

        <span className="mx-0.5 h-3.5 w-px shrink-0 bg-zinc-300" />

        <button
          type="button"
          onClick={() => jumpToSection("daftar-pustaka")}
          className={`shrink-0 rounded px-2 py-1 font-mono text-[11px] transition ${
            activeAnchor === "daftar-pustaka"
              ? "bg-zinc-900 font-medium text-white"
              : !bibliography.includeDaftarPustaka
                ? "text-zinc-400 line-through hover:bg-zinc-200/70"
                : "text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900"
          }`}
        >
          Pustaka ({bibliography.items.length})
        </button>
      </div>

      {/* Continuous Distraction-Free Manuscript Stream */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto px-6 py-8 sm:px-10"
      >
        <div className="mx-auto max-w-[680px] pb-28">
          {/* Quick Start Banner when Workspace is Empty */}
          {isBlankBannerVisible && (
            <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-md border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs text-zinc-600">
              <span>
                Kerangka makalah kosong siap diisi. Punya draf sebelumnya?
              </span>
              <div className="flex items-center gap-2">
                {onOpenImportModal && (
                  <button
                    type="button"
                    onClick={onOpenImportModal}
                    className="rounded border border-zinc-300 bg-white px-2.5 py-1 font-medium text-zinc-800 hover:bg-zinc-100"
                  >
                    Impor .docx / Teks
                  </button>
                )}
                {onLoadSamplePaper && (
                  <button
                    type="button"
                    onClick={onLoadSamplePaper}
                    className="rounded border border-zinc-300 bg-white px-2.5 py-1 font-medium text-zinc-800 hover:bg-zinc-100"
                  >
                    Lihat Contoh Jadi
                  </button>
                )}
                {onDismissBlankBanner && (
                  <button
                    type="button"
                    onClick={onDismissBlankBanner}
                    className="p-0.5 text-zinc-400 hover:text-zinc-800"
                    title="Tutup petunjuk"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ==================== SECTION: COVER ==================== */}
          <section
            data-editor-anchor="cover"
            onFocus={() => onSelectAnchor("cover")}
            className="scroll-mt-6"
          >
            <div className="mb-3 flex items-center gap-3">
              <span className="w-11 shrink-0 text-right font-mono text-[10px] font-medium tracking-wider text-zinc-400 uppercase">
                SAMPUL
              </span>
              <div className="h-px flex-1 bg-zinc-100" />
            </div>

            <div className="pl-14">
              {/* Document Type Label */}
              <input
                type="text"
                value={cover.paperTypeLabel}
                onChange={(e) =>
                  updateCover({ paperTypeLabel: e.target.value })
                }
                placeholder="MAKALAH"
                className="mb-1 w-full bg-transparent font-mono text-xs font-semibold tracking-wider text-zinc-500 uppercase focus:text-zinc-900 focus:outline-none"
              />

              {/* Paper Title */}
              <textarea
                rows={Math.max(2, Math.ceil(cover.title.length / 52))}
                value={cover.title}
                onChange={(e) => updateCover({ title: e.target.value })}
                placeholder="JUDUL LENGKAP MAKALAH..."
                className="w-full resize-none bg-transparent text-xl leading-snug font-bold tracking-tight text-zinc-900 uppercase placeholder:text-zinc-300 focus:outline-none"
              />

              {/* Clean Property Sheet */}
              <div className="mt-4 divide-y divide-zinc-100 border-y border-zinc-200/80 text-xs">
                <div className="flex items-center gap-3 py-2">
                  <span className="w-32 shrink-0 text-zinc-400">Pengantar</span>
                  <input
                    type="text"
                    value={cover.subtitle}
                    onChange={(e) => updateCover({ subtitle: e.target.value })}
                    placeholder="Disusun untuk Memenuhi Tugas Mata Kuliah..."
                    className="flex-1 bg-transparent text-zinc-800 placeholder:text-zinc-300 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-3 py-2">
                  <span className="w-32 shrink-0 text-zinc-400">
                    Logo Instansi
                  </span>
                  {cover.logoDataUrl ? (
                    <div className="flex flex-1 flex-wrap items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={cover.logoDataUrl}
                        alt="Logo"
                        className="h-9 w-9 rounded border border-zinc-200 bg-white p-0.5 object-contain"
                      />
                      <div className="flex flex-1 items-center gap-2 min-w-[160px]">
                        <span className="font-mono text-[10px] text-zinc-400">
                          Ukuran
                        </span>
                        <input
                          type="range"
                          aria-label="Ukuran logo kampus dalam cm"
                          min={2.5}
                          max={8}
                          step={0.5}
                          value={cover.logoSizeCm ?? 5}
                          onChange={(e) =>
                            updateCover({
                              logoSizeCm: parseFloat(e.target.value) || 5,
                            })
                          }
                          className="h-1 flex-1 cursor-pointer accent-zinc-900"
                        />
                        <input
                          type="number"
                          aria-label="Nilai ukuran logo dalam cm"
                          min={2.5}
                          max={8}
                          step={0.5}
                          value={cover.logoSizeCm ?? 5}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value);
                            updateCover({
                              logoSizeCm: Number.isFinite(v)
                                ? Math.max(2.5, Math.min(8, v))
                                : 5,
                            });
                          }}
                          className="w-12 rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-right font-mono text-[11px] text-zinc-800 focus:border-zinc-900 focus:bg-white focus:outline-none"
                        />
                        <span className="font-mono text-[10px] text-zinc-400">
                          cm
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label="Hapus logo kampus"
                        onClick={() => updateCover({ logoDataUrl: null })}
                        className="inline-flex items-center gap-0.5 text-[11px] text-zinc-400 hover:text-red-600"
                      >
                        <X className="h-3 w-3" /> Hapus
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 text-zinc-500 hover:text-zinc-900"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Unggah logo kampus (PNG/JPG)</span>
                    </button>
                  )}
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </div>

                <div className="flex items-center gap-3 py-2">
                  <span className="w-32 shrink-0 text-zinc-400">
                    Mata Kuliah
                  </span>
                  <input
                    type="text"
                    value={cover.courseName}
                    onChange={(e) =>
                      updateCover({ courseName: e.target.value })
                    }
                    placeholder="Nama Mata Kuliah"
                    className="flex-1 bg-transparent text-zinc-800 placeholder:text-zinc-300 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-3 py-2">
                  <span className="w-32 shrink-0 text-zinc-400">
                    Dosen Pengampu
                  </span>
                  <input
                    type="text"
                    value={cover.lecturerName}
                    onChange={(e) =>
                      updateCover({ lecturerName: e.target.value })
                    }
                    placeholder="Nama Dosen & Gelar"
                    className="flex-1 bg-transparent text-zinc-800 placeholder:text-zinc-300 focus:outline-none"
                  />
                </div>

                <div className="flex items-start gap-3 py-2.5">
                  <span className="w-32 shrink-0 pt-1 text-zinc-400">
                    Penyusun
                  </span>
                  <div className="flex-1 space-y-1.5">
                    {cover.authors.map((author, idx) => (
                      <div key={author.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={author.name}
                          onChange={(e) => {
                            const next = [...cover.authors];
                            next[idx] = { ...author, name: e.target.value };
                            updateCover({ authors: next });
                          }}
                          placeholder="Nama Lengkap"
                          className="flex-1 rounded border border-transparent bg-zinc-50/70 px-2 py-1 text-zinc-800 focus:border-zinc-300 focus:bg-white focus:outline-none"
                        />
                        <input
                          type="text"
                          value={author.nim}
                          onChange={(e) => {
                            const next = [...cover.authors];
                            next[idx] = { ...author, nim: e.target.value };
                            updateCover({ authors: next });
                          }}
                          placeholder="NIM"
                          className="w-28 rounded border border-transparent bg-zinc-50/70 px-2 py-1 font-mono text-zinc-800 focus:border-zinc-300 focus:bg-white focus:outline-none"
                        />
                        {cover.authors.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateCover({
                                authors: cover.authors.filter(
                                  (_, i) => i !== idx
                                ),
                              })
                            }
                            className="text-zinc-300 hover:text-red-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updateCover({
                          authors: [
                            ...cover.authors,
                            { id: createId("author"), name: "", nim: "" },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-400 hover:text-zinc-900"
                    >
                      <Plus className="h-3 w-3" /> Anggota
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3 py-2">
                  <span className="w-32 shrink-0 text-zinc-400">
                    Program Studi
                  </span>
                  <input
                    type="text"
                    value={cover.programStudy}
                    onChange={(e) =>
                      updateCover({ programStudy: e.target.value })
                    }
                    placeholder="PROGRAM STUDI..."
                    className="flex-1 bg-transparent uppercase text-zinc-800 placeholder:text-zinc-300 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-3 py-2">
                  <span className="w-32 shrink-0 text-zinc-400">Fakultas</span>
                  <input
                    type="text"
                    value={cover.faculty}
                    onChange={(e) => updateCover({ faculty: e.target.value })}
                    placeholder="FAKULTAS..."
                    className="flex-1 bg-transparent uppercase text-zinc-800 placeholder:text-zinc-300 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-3 py-2">
                  <span className="w-32 shrink-0 text-zinc-400">
                    Perguruan Tinggi
                  </span>
                  <input
                    type="text"
                    value={cover.university}
                    onChange={(e) =>
                      updateCover({ university: e.target.value })
                    }
                    placeholder="UNIVERSITAS..."
                    className="flex-1 bg-transparent uppercase text-zinc-800 placeholder:text-zinc-300 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-3 py-2">
                  <span className="w-32 shrink-0 text-zinc-400">
                    Kota & Tahun
                  </span>
                  <div className="flex flex-1 items-center gap-3">
                    <input
                      type="text"
                      value={cover.city}
                      onChange={(e) => updateCover({ city: e.target.value })}
                      placeholder="KOTA"
                      className="flex-1 bg-transparent uppercase text-zinc-800 placeholder:text-zinc-300 focus:outline-none"
                    />
                    <span className="text-zinc-300">/</span>
                    <input
                      type="text"
                      value={cover.year}
                      onChange={(e) => updateCover({ year: e.target.value })}
                      placeholder="2026"
                      className="w-20 bg-transparent font-mono text-zinc-800 placeholder:text-zinc-300 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ==================== SECTION: KATA PENGANTAR ==================== */}
          <section
            data-editor-anchor="kata-pengantar"
            onFocus={() => onSelectAnchor("kata-pengantar")}
            className="mt-12 scroll-mt-6 pt-8 border-t border-zinc-200/80"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-baseline gap-3">
                <span className="w-11 shrink-0 text-right font-mono text-[11px] font-medium text-zinc-400">
                  i
                </span>
                <h2 className="text-base font-bold tracking-tight text-zinc-900 uppercase">
                  Kata Pengantar
                </h2>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChangePaper({
                    ...paper,
                    frontMatter: {
                      ...frontMatter,
                      includeKataPengantar: !frontMatter.includeKataPengantar,
                    },
                  })
                }
                className="inline-flex items-center gap-1.5 rounded border border-zinc-200 px-2 py-0.5 font-mono text-[10px] text-zinc-500 hover:border-zinc-400 hover:text-zinc-900"
              >
                {frontMatter.includeKataPengantar ? (
                  <>
                    <Eye className="h-3 w-3" /> Aktif
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3 w-3" /> Nonaktif
                  </>
                )}
              </button>
            </div>

            {frontMatter.includeKataPengantar && (
              <div className="space-y-4">
                <BlockListEditor
                  blocks={frontMatter.kataPengantarBlocks}
                  onFocusBlock={() => onSelectAnchor("kata-pengantar")}
                  onChange={(nextBlocks) =>
                    onChangePaper({
                      ...paper,
                      frontMatter: {
                        ...frontMatter,
                        kataPengantarBlocks: nextBlocks,
                      },
                    })
                  }
                />

                <div className="flex items-center justify-end gap-3 pl-14 pt-2 text-xs">
                  <input
                    type="text"
                    value={frontMatter.signatureCityDate}
                    onChange={(e) =>
                      onChangePaper({
                        ...paper,
                        frontMatter: {
                          ...frontMatter,
                          signatureCityDate: e.target.value,
                        },
                      })
                    }
                    placeholder="Kota, Bulan Tahun"
                    className="w-44 border-b border-zinc-200 bg-transparent py-1 text-right text-zinc-700 focus:border-zinc-900 focus:outline-none"
                  />
                  <span className="text-zinc-300">·</span>
                  <input
                    type="text"
                    value={frontMatter.signatureLabel}
                    onChange={(e) =>
                      onChangePaper({
                        ...paper,
                        frontMatter: {
                          ...frontMatter,
                          signatureLabel: e.target.value,
                        },
                      })
                    }
                    placeholder="Penulis"
                    className="w-24 border-b border-zinc-200 bg-transparent py-1 text-right text-zinc-700 focus:border-zinc-900 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </section>

          {/* ==================== SECTION: DAFTAR ISI ==================== */}
          <section
            data-editor-anchor="daftar-isi"
            onClick={() => onSelectAnchor("daftar-isi")}
            className="mt-10 scroll-mt-6 border-t border-zinc-200/80 pt-6"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-baseline gap-3">
                <span className="w-11 shrink-0 text-right font-mono text-[11px] font-medium text-zinc-400">
                  {frontMatter.includeKataPengantar ? "ii" : "i"}
                </span>
                <div>
                  <h2 className="text-sm font-bold text-zinc-900 uppercase">
                    Daftar Isi Otomatis
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Disusun otomatis dari seluruh judul BAB & Sub-bab beserta
                    nomor halaman Romawi/Arab.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChangePaper({
                    ...paper,
                    frontMatter: {
                      ...frontMatter,
                      includeDaftarIsi: !frontMatter.includeDaftarIsi,
                    },
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded border border-zinc-200 px-2 py-0.5 font-mono text-[10px] text-zinc-500 hover:border-zinc-400 hover:text-zinc-900"
              >
                {frontMatter.includeDaftarIsi ? (
                  <>
                    <Eye className="h-3 w-3" /> Aktif
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3 w-3" /> Nonaktif
                  </>
                )}
              </button>
            </div>
          </section>

          {/* ==================== SECTIONS: CHAPTERS (BAB I .. N) ==================== */}
          {chapters.map((chapter, chIdx) => {
            const anchor: SectionAnchorId = `chapter-${chapter.id}`;
            const babLabel = formatChapterLabel(
              chIdx,
              paper.formatConfig.chapterNumberType
            );

            const updateChapter = (updated: ChapterNode) => {
              const next = [...chapters];
              next[chIdx] = updated;
              onChangePaper({ ...paper, chapters: next });
            };

            const moveChapter = (dir: -1 | 1) => {
              const target = chIdx + dir;
              if (target < 0 || target >= chapters.length) return;
              const next = [...chapters];
              const [picked] = next.splice(chIdx, 1);
              next.splice(target, 0, picked);
              onChangePaper({ ...paper, chapters: next });
            };

            const deleteChapter = () => {
              if (chapters.length <= 1) return;
              const hasContent =
                hasNonEmptyBlocks(chapter.blocks) ||
                chapter.sections.some(hasNonEmptySubSection);
              if (
                hasContent &&
                !window.confirm(
                  `Hapus ${babLabel} (${chapter.title || "Tanpa Judul"}) beserta seluruh isinya?`
                )
              ) {
                return;
              }
              onChangePaper({
                ...paper,
                chapters: chapters.filter((_, i) => i !== chIdx),
              });
            };

            const updateSubSection = (secIdx: number, nextSec: SubSectionNode) => {
              const nextSecs = [...chapter.sections];
              nextSecs[secIdx] = nextSec;
              updateChapter({ ...chapter, sections: nextSecs });
            };

            return (
              <section
                key={chapter.id}
                data-editor-anchor={anchor}
                onFocus={() => onSelectAnchor(anchor)}
                className="mt-12 scroll-mt-6 border-t-2 border-zinc-900/10 pt-8"
              >
                {/* Chapter Heading Row */}
                <div className="group mb-6 flex items-baseline gap-3">
                  <span className="w-11 shrink-0 text-right font-mono text-[11px] font-semibold text-zinc-400">
                    {babLabel}
                  </span>
                  <input
                    type="text"
                    value={chapter.title}
                    onChange={(e) =>
                      updateChapter({ ...chapter, title: e.target.value })
                    }
                    placeholder="JUDUL BAB..."
                    className="flex-1 bg-transparent text-lg font-bold tracking-tight text-zinc-900 uppercase placeholder:text-zinc-300 focus:outline-none"
                  />
                  <div className="flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                    <button
                      type="button"
                      disabled={chIdx === 0}
                      onClick={() => moveChapter(-1)}
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-25"
                      title="Geser Bab ke atas"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={chIdx === chapters.length - 1}
                      onClick={() => moveChapter(1)}
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-25"
                      title="Geser Bab ke bawah"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    {chapters.length > 1 && (
                      <button
                        type="button"
                        onClick={deleteChapter}
                        className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                        title="Hapus Bab"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Optional Chapter Intro Paragraphs */}
                {chapter.blocks.length > 0 && (
                  <div className="mb-6">
                    <BlockListEditor
                      blocks={chapter.blocks}
                      onFocusBlock={() => onSelectAnchor(anchor)}
                      onChange={(nextBlocks) =>
                        updateChapter({ ...chapter, blocks: nextBlocks })
                      }
                      onPromoteParagraphToSubSection={(blkIdx, text) => {
                        const before = chapter.blocks.slice(0, blkIdx);
                        const after = chapter.blocks.slice(blkIdx + 1);
                        updateChapter({
                          ...chapter,
                          blocks: before,
                          sections: [
                            {
                              id: createId("sec"),
                              title: text,
                              blocks: after,
                              children: [],
                            },
                            ...chapter.sections,
                          ],
                        });
                      }}
                    />
                  </div>
                )}

                {/* Sub-sections Stream */}
                <div className="space-y-7">
                  {chapter.sections.map((sec, secIdx) => {
                    const prefix = formatSubSectionPrefix(
                      paper.formatConfig.numberingStyle,
                      chIdx,
                      secIdx
                    );
                    return (
                      <div key={sec.id} className="space-y-2">
                        {/* Sub-section Heading Line */}
                        <div className="group flex items-baseline gap-3">
                          <span className="w-11 shrink-0 text-right font-mono text-xs font-semibold text-zinc-500 select-none">
                            {prefix}
                          </span>
                          <input
                            type="text"
                            value={sec.title}
                            onChange={(e) =>
                              updateSubSection(secIdx, {
                                ...sec,
                                title: e.target.value,
                              })
                            }
                            placeholder="Judul Sub-Bab..."
                            className="flex-1 bg-transparent text-[15px] font-semibold text-zinc-900 placeholder:text-zinc-300 focus:outline-none"
                          />
                          <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                            <button
                              type="button"
                              onClick={() =>
                                updateSubSection(secIdx, {
                                  ...sec,
                                  children: [
                                    ...sec.children,
                                    {
                                      id: createId("subsec"),
                                      title: "Sub-poin",
                                      blocks: [
                                        {
                                          id: createId("p"),
                                          type: "paragraph",
                                          text: "",
                                          indent: true,
                                        },
                                      ],
                                      children: [],
                                    },
                                  ],
                                })
                              }
                              className="rounded px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
                              title="Tambah anak sub-bab"
                            >
                              + Sub
                            </button>
                            <button
                              type="button"
                              aria-label={`Hapus sub-bab ${sec.title}`}
                              onClick={() => {
                                if (
                                  hasNonEmptySubSection(sec) &&
                                  !window.confirm(
                                    `Hapus sub-bab "${sec.title || prefix}" beserta isinya?`
                                  )
                                ) {
                                  return;
                                }
                                updateChapter({
                                  ...chapter,
                                  sections: chapter.sections.filter(
                                    (_, i) => i !== secIdx
                                  ),
                                });
                              }}
                              className="rounded p-1 text-zinc-300 hover:text-red-600"
                              title="Hapus Sub-Bab"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        {/* Sub-section Paragraphs */}
                        <BlockListEditor
                          blocks={sec.blocks}
                          onFocusBlock={() => onSelectAnchor(anchor)}
                          onChange={(nextBlocks) =>
                            updateSubSection(secIdx, {
                              ...sec,
                              blocks: nextBlocks,
                            })
                          }
                          onPromoteParagraphToSubSection={(blkIdx, text) => {
                            const before = sec.blocks.slice(0, blkIdx);
                            const after = sec.blocks.slice(blkIdx + 1);
                            const nextSecs = [...chapter.sections];
                            nextSecs[secIdx] = { ...sec, blocks: before };
                            nextSecs.splice(secIdx + 1, 0, {
                              id: createId("sec"),
                              title: text,
                              blocks: after,
                              children: [],
                            });
                            updateChapter({ ...chapter, sections: nextSecs });
                          }}
                        />

                        {/* Level-2 Nested Sub-sub-sections */}
                        {sec.children.length > 0 && (
                          <div className="space-y-5 pt-2">
                            {sec.children.map((sub, subIdx) => {
                              const subPrefix = formatSubSectionPrefix(
                                paper.formatConfig.numberingStyle,
                                chIdx,
                                secIdx,
                                subIdx
                              );
                              return (
                                <div key={sub.id} className="space-y-1.5">
                                  <div className="group flex items-baseline gap-3">
                                    <span className="w-11 shrink-0 text-right font-mono text-[11px] text-zinc-400 select-none">
                                      {subPrefix}
                                    </span>
                                    <input
                                      type="text"
                                      value={sub.title}
                                      onChange={(e) => {
                                        const nextChildren = [...sec.children];
                                        nextChildren[subIdx] = {
                                          ...sub,
                                          title: e.target.value,
                                        };
                                        updateSubSection(secIdx, {
                                          ...sec,
                                          children: nextChildren,
                                        });
                                      }}
                                      placeholder="Judul Anak Sub-Bab..."
                                      className="flex-1 bg-transparent text-sm font-semibold text-zinc-800 focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      aria-label={`Hapus anak sub-bab ${sub.title}`}
                                      onClick={() => {
                                        if (
                                          hasNonEmptySubSection(sub) &&
                                          !window.confirm(
                                            `Hapus anak sub-bab "${sub.title || subPrefix}" beserta isinya?`
                                          )
                                        ) {
                                          return;
                                        }
                                        updateSubSection(secIdx, {
                                          ...sec,
                                          children: sec.children.filter(
                                            (_, i) => i !== subIdx
                                          ),
                                        });
                                      }}
                                      className="opacity-0 group-hover:opacity-100 text-zinc-300 hover:text-red-600"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </div>
                                  <BlockListEditor
                                    blocks={sub.blocks}
                                    onFocusBlock={() => onSelectAnchor(anchor)}
                                    onChange={(nextBlocks) => {
                                      const nextChildren = [...sec.children];
                                      nextChildren[subIdx] = {
                                        ...sub,
                                        blocks: nextBlocks,
                                      };
                                      updateSubSection(secIdx, {
                                        ...sec,
                                        children: nextChildren,
                                      });
                                    }}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Add Sub-section Inline Action */}
                <div className="mt-5 pl-14">
                  <button
                    type="button"
                    onClick={() =>
                      updateChapter({
                        ...chapter,
                        sections: [
                          ...chapter.sections,
                          {
                            id: createId("sec"),
                            title: "",
                            blocks: [
                              {
                                id: createId("p"),
                                type: "paragraph",
                                text: "",
                                indent: true,
                              },
                            ],
                            children: [],
                          },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded border border-dashed border-zinc-300 px-2.5 py-1 font-mono text-[11px] text-zinc-500 hover:border-zinc-900 hover:text-zinc-900"
                  >
                    <Plus className="h-3 w-3" />
                    Tambah Sub-Bab{" "}
                    {formatSubSectionPrefix(
                      paper.formatConfig.numberingStyle,
                      chIdx,
                      chapter.sections.length
                    )}
                  </button>
                </div>
              </section>
            );
          })}

          {/* ==================== SECTION: DAFTAR PUSTAKA ==================== */}
          <section
            data-editor-anchor="daftar-pustaka"
            onFocus={() => onSelectAnchor("daftar-pustaka")}
            className="mt-12 scroll-mt-6 border-t-2 border-zinc-900/10 pt-8"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-baseline gap-3">
                <span className="w-11 shrink-0 text-right font-mono text-[10px] font-semibold text-zinc-400">
                  REF
                </span>
                <h2 className="text-base font-bold tracking-tight text-zinc-900 uppercase">
                  Daftar Pustaka
                </h2>
              </div>

              <div className="flex items-center gap-3">
                <label className="flex cursor-pointer items-center gap-1.5 font-mono text-[11px] text-zinc-500">
                  <input
                    type="checkbox"
                    checked={bibliography.autoSortAlphabetical}
                    onChange={(e) =>
                      onChangePaper({
                        ...paper,
                        bibliography: {
                          ...bibliography,
                          autoSortAlphabetical: e.target.checked,
                        },
                      })
                    }
                    className="accent-zinc-900"
                  />
                  Urut A–Z
                </label>

                <button
                  type="button"
                  onClick={() =>
                    onChangePaper({
                      ...paper,
                      bibliography: {
                        ...bibliography,
                        includeDaftarPustaka:
                          !bibliography.includeDaftarPustaka,
                      },
                    })
                  }
                  className="inline-flex items-center gap-1 rounded border border-zinc-200 px-2 py-0.5 font-mono text-[10px] text-zinc-500 hover:border-zinc-400 hover:text-zinc-900"
                >
                  {bibliography.includeDaftarPustaka ? (
                    <>
                      <Eye className="h-3 w-3" /> Aktif
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3 w-3" /> Nonaktif
                    </>
                  )}
                </button>
              </div>
            </div>

            {bibliography.includeDaftarPustaka && (
              <div className="space-y-3 pl-14">
                {bibliography.items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="group flex items-start gap-2 border-b border-zinc-100 pb-2"
                  >
                    <textarea
                      rows={Math.max(1, Math.ceil(item.text.length / 78))}
                      value={item.text}
                      onChange={(e) => {
                        const next = [...bibliography.items];
                        next[idx] = { ...item, text: e.target.value };
                        onChangePaper({
                          ...paper,
                          bibliography: { ...bibliography, items: next },
                        });
                      }}
                      placeholder="Nama Belakang, Inisial. (Tahun). *Judul Karya*. Kota: Penerbit."
                      className="flex-1 resize-none bg-transparent text-[13.5px] leading-relaxed text-zinc-800 placeholder:text-zinc-300 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onChangePaper({
                          ...paper,
                          bibliography: {
                            ...bibliography,
                            items: bibliography.items.filter(
                              (_, i) => i !== idx
                            ),
                          },
                        })
                      }
                      className="mt-1 text-zinc-300 opacity-0 group-hover:opacity-100 hover:text-red-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onChangePaper({
                        ...paper,
                        bibliography: {
                          ...bibliography,
                          items: [
                            ...bibliography.items,
                            { id: createId("bib"), text: "" },
                          ],
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-500 hover:text-zinc-900"
                  >
                    <Plus className="h-3 w-3" /> Referensi Baru
                  </button>
                </div>

                {/* Clean Bulk Paste */}
                <div className="mt-4 rounded-md border border-zinc-200 bg-zinc-50/50 p-3">
                  <textarea
                    rows={2}
                    value={bulkRefsText}
                    onChange={(e) => setBulkRefsText(e.target.value)}
                    placeholder="Tempel banyak daftar referensi sekaligus dari Google Scholar / Mendeley (1 baris = 1 sumber)..."
                    className="w-full resize-none bg-transparent text-xs text-zinc-700 placeholder:text-zinc-400 focus:outline-none"
                  />
                  {bulkRefsText.trim() && (
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={handleAddBulkRefs}
                        className="rounded bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-zinc-800"
                      >
                        Tambahkan Semua
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

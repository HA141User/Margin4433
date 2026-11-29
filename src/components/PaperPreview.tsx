"use client";

import React, { useEffect, useRef, useState } from "react";
import { Ruler, Minus, Plus } from "lucide-react";
import { SectionAnchorId } from "@/components/SectionEditor";
import {
  NestedListNode,
  buildNestedListTree,
  formatChapterLabel,
  formatSubSectionPrefix,
  parseInlineRuns,
  sortBibliographyItems,
  toRoman,
} from "@/lib/presets";
import { ContentBlock, PaperDocument } from "@/types/paper";

interface PaperPreviewProps {
  paper: PaperDocument;
  activeAnchor: SectionAnchorId;
}

function FormattedInline({ text }: { text: string }) {
  const runs = parseInlineRuns(text);
  return (
    <>
      {runs.map((r, i) => {
        if (r.bold && r.italic) {
          return (
            <strong key={i}>
              <em>{r.text}</em>
            </strong>
          );
        }
        if (r.bold) return <strong key={i}>{r.text}</strong>;
        if (r.italic) return <em key={i}>{r.text}</em>;
        return <React.Fragment key={i}>{r.text}</React.Fragment>;
      })}
    </>
  );
}

function RenderNestedList({
  nodes,
  ordered,
  depth,
}: {
  nodes: NestedListNode[];
  ordered: boolean;
  depth: number;
}) {
  if (nodes.length === 0) return null;
  const Tag = ordered ? "ol" : "ul";
  const styleClass = ordered
    ? depth === 0
      ? "list-decimal"
      : depth === 1
        ? "list-[lower-alpha]"
        : "list-[lower-roman]"
    : depth === 0
      ? "list-disc"
      : depth === 1
        ? "list-[circle]"
        : "list-[square]";

  return (
    <Tag
      className={`space-y-1 pl-6 ${styleClass}`}
      style={{ textAlign: "justify" }}
    >
      {nodes.map((node, idx) => (
        <li key={idx}>
          <FormattedInline text={node.text} />
          {node.children.length > 0 && (
            <div className="mt-1">
              <RenderNestedList
                nodes={node.children}
                ordered={ordered}
                depth={depth + 1}
              />
            </div>
          )}
        </li>
      ))}
    </Tag>
  );
}

function RenderBlocks({
  blocks,
  paper,
}: {
  blocks: ContentBlock[];
  paper: PaperDocument;
}) {
  const { formatConfig } = paper;
  return (
    <div
      style={{
        lineHeight: formatConfig.lineSpacing,
        fontSize: `${formatConfig.fontSizePt}pt`,
      }}
      className="space-y-2.5"
    >
      {blocks.map((block) => {
        if (block.type === "paragraph") {
          if (!block.text.trim()) return null;
          return (
            <p
              key={block.id}
              style={{
                textAlign: block.align || "justify",
                textIndent:
                  block.indent !== false &&
                  (block.align || "justify") === "justify"
                    ? `${formatConfig.firstLineIndentCm}cm`
                    : "0",
              }}
            >
              <FormattedInline text={block.text} />
            </p>
          );
        }
        if (block.type === "list") {
          const tree = buildNestedListTree(block.items, block.levels);
          if (tree.length === 0) return null;
          return (
            <RenderNestedList
              key={block.id}
              nodes={tree}
              ordered={block.ordered}
              depth={0}
            />
          );
        }
        if (block.type === "table") {
          const showHeader =
            block.hasHeader !== false && block.headers.length > 0;
          const colCount = Math.max(
            showHeader ? block.headers.length : 0,
            ...block.rows.map((r) => r.length),
            1
          );
          return (
            <div key={block.id} className="my-3">
              <table className="w-full border-collapse border border-black text-left">
                {showHeader && (
                  <thead>
                    <tr>
                      {Array.from({ length: colCount }, (_, i) => (
                        <th
                          key={i}
                          className="border border-black px-2 py-1 text-center font-bold"
                        >
                          <FormattedInline text={block.headers[i] || ""} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody>
                  {block.rows.map((r, rIdx) => (
                    <tr key={rIdx}>
                      {Array.from({ length: colCount }, (_, cIdx) => (
                        <td key={cIdx} className="border border-black px-2 py-1">
                          <FormattedInline text={r[cIdx] || ""} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {block.caption && (
                <div className="mt-1 text-center text-[11pt] italic">
                  {block.caption}
                </div>
              )}
            </div>
          );
        }
        if (block.type === "image") {
          return (
            <div key={block.id} className="my-3 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={block.dataUrl}
                alt={block.caption || ""}
                style={{ width: `${block.widthCm || 10}cm` }}
                className="mx-auto object-contain"
              />
              {block.caption && (
                <div className="mt-1 text-[11pt] italic">{block.caption}</div>
              )}
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}

interface A4SheetProps {
  paper: PaperDocument;
  anchorId: SectionAnchorId;
  isActive: boolean;
  showGuides: boolean;
  sheetMeta: string;
  pageNumberTopRightHint?: string;
  pageNumberBottomCenter?: string;
  children: React.ReactNode;
}

function A4Sheet({
  paper,
  anchorId,
  isActive,
  showGuides,
  sheetMeta,
  pageNumberTopRightHint,
  pageNumberBottomCenter,
  children,
}: A4SheetProps) {
  const { marginsCm, fontSizePt } = paper.formatConfig;
  return (
    <div
      data-preview-anchor={anchorId}
      className="mx-auto w-[21cm] scroll-mt-8"
    >
      <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] text-zinc-500 select-none">
        <span>{sheetMeta}</span>
        {isActive && (
          <span className="rounded bg-zinc-900 px-1.5 py-0.5 text-[9px] font-medium text-white">
            BAGIAN AKTIF
          </span>
        )}
      </div>

      <div
        className={`relative min-h-[29.7cm] w-[21cm] bg-white text-black transition-shadow paper-serif ${
          isActive
            ? "shadow-[0_4px_20px_rgba(0,0,0,0.12)] ring-1 ring-zinc-400"
            : "shadow-[0_2px_10px_rgba(0,0,0,0.07)] ring-1 ring-zinc-300/80"
        }`}
      >
        {showGuides && (
          <div
            style={{
              top: `${marginsCm.top}cm`,
              left: `${marginsCm.left}cm`,
              right: `${marginsCm.right}cm`,
              bottom: `${marginsCm.bottom}cm`,
            }}
            className="pointer-events-none absolute border border-dashed border-sky-500/45"
          >
            <span className="absolute -top-4 left-0 font-mono text-[9px] text-sky-600/80">
              {marginsCm.left}·{marginsCm.top}·{marginsCm.right}·
              {marginsCm.bottom} cm
            </span>
          </div>
        )}

        {pageNumberTopRightHint && (
          <div
            style={{
              top: `${Math.max(1.2, marginsCm.top - 1.2)}cm`,
              right: `${marginsCm.right}cm`,
            }}
            className="absolute font-sans text-[9px] text-zinc-400 select-none"
            title="Halaman lanjutan bab ini akan bernomor di kanan atas saat diekspor"
          >
            {pageNumberTopRightHint}
          </div>
        )}

        <div
          style={{
            paddingTop: `${marginsCm.top}cm`,
            paddingLeft: `${marginsCm.left}cm`,
            paddingRight: `${marginsCm.right}cm`,
            paddingBottom: `${marginsCm.bottom}cm`,
            minHeight: "29.7cm",
          }}
          className="flex flex-col"
        >
          {children}
        </div>

        {pageNumberBottomCenter && (
          <div
            style={{
              bottom: `${Math.max(1.2, marginsCm.bottom - 1.2)}cm`,
              left: `${marginsCm.left}cm`,
              right: `${marginsCm.right}cm`,
              fontSize: `${fontSizePt}pt`,
            }}
            className="absolute text-center"
          >
            {pageNumberBottomCenter}
          </div>
        )}
      </div>
    </div>
  );
}

export function PaperPreview({ paper, activeAnchor }: PaperPreviewProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.76);
  const [showGuides, setShowGuides] = useState(false);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const targetEl = container.querySelector(
      `[data-preview-anchor="${activeAnchor}"]`
    );
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [activeAnchor]);

  const { cover, formatConfig, frontMatter, chapters, bibliography } = paper;
  const validAuthors = cover.authors.filter(
    (a) => a.name.trim() || a.nim.trim()
  );

  let romanCounter = 1;
  const kpRoman = frontMatter.includeKataPengantar
    ? toRoman(romanCounter++, true)
    : null;
  const diRoman = frontMatter.includeDaftarIsi
    ? toRoman(romanCounter++, true)
    : null;

  const sortedBib = sortBibliographyItems(
    bibliography.items,
    bibliography.autoSortAlphabetical
  );

  const totalSections =
    1 +
    (frontMatter.includeKataPengantar ? 1 : 0) +
    (frontMatter.includeDaftarIsi ? 1 : 0) +
    chapters.length +
    (bibliography.includeDaftarPustaka ? 1 : 0);

  return (
    <div className="flex h-full flex-col bg-[#E8E8E5]">
      {/* Precision Print Workbench Bar */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-zinc-300/80 bg-zinc-100 px-4 font-mono text-[11px] text-zinc-600">
        <div className="flex items-center gap-2 truncate">
          <span className="font-semibold text-zinc-800">PRATINJAU A4</span>
          <span className="text-zinc-300">·</span>
          <span>{totalSections} BAGIAN</span>
          <span className="hidden text-zinc-300 xl:inline">·</span>
          <span className="hidden truncate text-[10px] text-zinc-500 xl:inline">
            Paginasi cetak dihitung presisi saat ekspor
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Tampilkan garis bantu margin"
            onClick={() => setShowGuides((v) => !v)}
            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] transition ${
              showGuides
                ? "border-zinc-900 bg-zinc-900 text-white"
                : "border-zinc-300 bg-white text-zinc-600 hover:text-zinc-900"
            }`}
          >
            <Ruler className="h-3 w-3" />
            Margin
          </button>

          <div className="flex items-center rounded border border-zinc-300 bg-white">
            <button
              type="button"
              aria-label="Perkecil tampilan kertas"
              onClick={() =>
                setScale((s) => Math.max(0.5, Number((s - 0.08).toFixed(2))))
              }
              className="px-1.5 py-0.5 text-zinc-500 hover:text-zinc-900"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="w-10 text-center text-[10px] font-medium text-zinc-800">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              aria-label="Perbesar tampilan kertas"
              onClick={() =>
                setScale((s) => Math.min(1.05, Number((s + 0.08).toFixed(2))))
              }
              className="px-1.5 py-0.5 text-zinc-500 hover:text-zinc-900"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Canvas */}
      <div ref={scrollContainerRef} className="flex-1 overflow-auto p-6">
        <div style={{ zoom: scale }} className="space-y-10 pb-16">
          {/* SHEET 1: COVER */}
          <A4Sheet
            paper={paper}
            anchorId="cover"
            isActive={activeAnchor === "cover"}
            showGuides={showGuides}
            sheetMeta="BAGIAN 1 / SAMPUL — TANPA NOMOR HALAMAN"
          >
            <div
              style={{ fontSize: `${formatConfig.fontSizePt}pt` }}
              className="flex flex-1 flex-col items-center justify-between text-center"
            >
              <div className="space-y-4 pt-2">
                {cover.paperTypeLabel.trim() && (
                  <div className="text-[14pt] font-bold uppercase tracking-wide">
                    {cover.paperTypeLabel}
                  </div>
                )}
                {cover.title.trim() ? (
                  <div className="text-[14pt] font-bold uppercase leading-snug">
                    {cover.title}
                  </div>
                ) : (
                  <div className="text-[14pt] font-bold uppercase leading-snug text-zinc-300">
                    JUDUL MAKALAH ANDA
                  </div>
                )}
                {cover.subtitle.trim() && (
                  <div className="pt-1 leading-relaxed">
                    <FormattedInline text={cover.subtitle} />
                  </div>
                )}
              </div>

              {cover.logoDataUrl ? (
                <div className="my-6 flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cover.logoDataUrl}
                    alt="Logo"
                    style={{
                      width: `${cover.logoSizeCm ?? 5}cm`,
                      height: `${cover.logoSizeCm ?? 5}cm`,
                    }}
                    className="mx-auto object-contain"
                  />
                </div>
              ) : (
                <div className="my-10 h-24 w-24" />
              )}

              <div className="w-full space-y-5">
                {cover.courseName.trim() || cover.lecturerName.trim() ? (
                  <div className="space-y-1">
                    {cover.courseName.trim() && (
                      <div>Mata Kuliah: {cover.courseName}</div>
                    )}
                    {cover.lecturerName.trim() && (
                      <div>Dosen Pengampu: {cover.lecturerName}</div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1 text-zinc-300">
                    <div>Mata Kuliah: ...</div>
                    <div>Dosen Pengampu: ...</div>
                  </div>
                )}

                {validAuthors.length > 0 ? (
                  <div>
                    <div className="mb-2 font-bold">Disusun Oleh:</div>
                    <div className="mx-auto max-w-xs space-y-1">
                      {validAuthors.map((a) => {
                        const cleanName = parseInlineRuns(a.name || "")
                          .map((r) => r.text)
                          .join("")
                          .trim();
                        return (
                          <div key={a.id} className="flex justify-between gap-4">
                            <span>{cleanName || "-"}</span>
                            <span>{a.nim ? `(${a.nim})` : ""}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="text-zinc-300">
                    <div className="mb-1 font-bold">Disusun Oleh:</div>
                    <div>Nama Mahasiswa (NIM)</div>
                  </div>
                )}
              </div>

              <div className="space-y-1 pt-8 font-bold uppercase">
                {cover.programStudy || cover.faculty || cover.university ? (
                  <>
                    {cover.programStudy && <div>{cover.programStudy}</div>}
                    {cover.faculty && <div>{cover.faculty}</div>}
                    {cover.university && <div>{cover.university}</div>}
                  </>
                ) : (
                  <div className="space-y-1 text-zinc-300">
                    <div>PROGRAM STUDI ...</div>
                    <div>NAMA PERGURUAN TINGGI</div>
                  </div>
                )}
                {cover.city ? (
                  <div>{cover.city}</div>
                ) : (
                  <div className="text-zinc-300">KOTA</div>
                )}
                {cover.year && <div>{cover.year}</div>}
              </div>
            </div>
          </A4Sheet>

          {/* SHEET 2: KATA PENGANTAR */}
          {frontMatter.includeKataPengantar && (
            <A4Sheet
              paper={paper}
              anchorId="kata-pengantar"
              isActive={activeAnchor === "kata-pengantar"}
              showGuides={showGuides}
              sheetMeta={`KATA PENGANTAR — AWAL ROMAWI (${kpRoman})`}
              pageNumberBottomCenter={kpRoman || "i"}
            >
              <div className="mb-6 text-center text-[13pt] font-bold uppercase">
                {frontMatter.kataPengantarTitle || "KATA PENGANTAR"}
              </div>
              <RenderBlocks
                blocks={frontMatter.kataPengantarBlocks}
                paper={paper}
              />
              {(frontMatter.signatureCityDate || frontMatter.signatureLabel) && (
                <div
                  style={{ fontSize: `${formatConfig.fontSizePt}pt` }}
                  className="mt-10 ml-auto text-right"
                >
                  <div>{frontMatter.signatureCityDate}</div>
                  <div className="mt-12 font-medium">
                    {frontMatter.signatureLabel || "Penulis"}
                  </div>
                </div>
              )}
            </A4Sheet>
          )}

          {/* SHEET 3: DAFTAR ISI */}
          {frontMatter.includeDaftarIsi && (
            <A4Sheet
              paper={paper}
              anchorId="daftar-isi"
              isActive={activeAnchor === "daftar-isi"}
              showGuides={showGuides}
              sheetMeta={`DAFTAR ISI — ROMAWI (${diRoman}) · NOMOR FINAL DIHITUNG SAAT EKSPOR`}
              pageNumberBottomCenter={diRoman || "i"}
            >
              <div className="mb-6 text-center text-[13pt] font-bold uppercase">
                DAFTAR ISI
              </div>
              <div
                style={{ fontSize: `${formatConfig.fontSizePt}pt` }}
                className="space-y-2"
              >
                {frontMatter.includeKataPengantar && (
                  <div className="flex items-baseline justify-between font-bold">
                    <span>KATA PENGANTAR</span>
                    <span className="mx-2 flex-1 border-b border-dotted border-zinc-400" />
                    <span>{kpRoman}</span>
                  </div>
                )}
                <div className="flex items-baseline justify-between font-bold">
                  <span>DAFTAR ISI</span>
                  <span className="mx-2 flex-1 border-b border-dotted border-zinc-400" />
                  <span>{diRoman}</span>
                </div>

                {chapters.map((ch, chIdx) => {
                  const babLabel = formatChapterLabel(
                    chIdx,
                    formatConfig.chapterNumberType
                  );
                  const estPage = `~${chIdx + 1}`;
                  return (
                    <div key={ch.id} className="space-y-1.5 pt-1">
                      <div className="flex items-baseline justify-between font-bold">
                        <span>
                          {babLabel} {ch.title.toUpperCase()}
                        </span>
                        <span className="mx-2 flex-1 border-b border-dotted border-zinc-400" />
                        <span className="text-zinc-500">{estPage}</span>
                      </div>
                      {ch.sections.map((sec, secIdx) => {
                        const prefix = formatSubSectionPrefix(
                          formatConfig.numberingStyle,
                          chIdx,
                          secIdx
                        );
                        return (
                          <div key={sec.id} className="space-y-1 pl-5">
                            <div className="flex items-baseline justify-between">
                              <span>
                                {prefix} {sec.title || "Sub-Bab"}
                              </span>
                              <span className="mx-2 flex-1 border-b border-dotted border-zinc-300" />
                              <span className="text-zinc-400">{estPage}</span>
                            </div>
                            {sec.children.map((sub, subIdx) => {
                              const subPrefix = formatSubSectionPrefix(
                                formatConfig.numberingStyle,
                                chIdx,
                                secIdx,
                                subIdx
                              );
                              return (
                                <div
                                  key={sub.id}
                                  className="flex items-baseline justify-between pl-5"
                                >
                                  <span>
                                    {subPrefix} {sub.title}
                                  </span>
                                  <span className="mx-2 flex-1 border-b border-dotted border-zinc-300" />
                                  <span className="text-zinc-400">
                                    {estPage}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}

                {bibliography.includeDaftarPustaka && sortedBib.length > 0 && (
                  <div className="flex items-baseline justify-between pt-1 font-bold">
                    <span>
                      {(bibliography.title || "DAFTAR PUSTAKA").toUpperCase()}
                    </span>
                    <span className="mx-2 flex-1 border-b border-dotted border-zinc-400" />
                    <span className="text-zinc-500">~{chapters.length + 1}</span>
                  </div>
                )}
              </div>
            </A4Sheet>
          )}

          {/* CHAPTER SHEETS */}
          {chapters.map((ch, chIdx) => {
            const babLabel = formatChapterLabel(
              chIdx,
              formatConfig.chapterNumberType
            );
            const anchor: SectionAnchorId = `chapter-${ch.id}`;
            const estStartPage = String(chIdx + 1);
            return (
              <A4Sheet
                key={ch.id}
                paper={paper}
                anchorId={anchor}
                isActive={activeAnchor === anchor}
                showGuides={showGuides}
                sheetMeta={`${babLabel} — AWAL BAB DI TENGAH BAWAH${
                  formatConfig.pageNumberMode === "academic-standard"
                    ? " · LANJUTAN DI KANAN ATAS"
                    : ""
                }`}
                pageNumberTopRightHint={
                  formatConfig.pageNumberMode === "academic-standard"
                    ? "[Lanjutan: Kanan Atas]"
                    : undefined
                }
                pageNumberBottomCenter={estStartPage}
              >
                <div className="mb-6 text-center text-[13pt] font-bold uppercase leading-snug">
                  <div>{babLabel}</div>
                  <div>{ch.title || "JUDUL BAB"}</div>
                </div>

                {ch.blocks.length > 0 && (
                  <div className="mb-4">
                    <RenderBlocks blocks={ch.blocks} paper={paper} />
                  </div>
                )}

                <div className="space-y-4">
                  {ch.sections.map((sec, secIdx) => {
                    const prefix = formatSubSectionPrefix(
                      formatConfig.numberingStyle,
                      chIdx,
                      secIdx
                    );
                    return (
                      <div key={sec.id} className="space-y-2">
                        <div
                          style={{ fontSize: `${formatConfig.fontSizePt}pt` }}
                          className="font-bold"
                        >
                          {prefix} {sec.title || "..."}
                        </div>
                        <RenderBlocks blocks={sec.blocks} paper={paper} />

                        {sec.children.map((sub, subIdx) => {
                          const subPrefix = formatSubSectionPrefix(
                            formatConfig.numberingStyle,
                            chIdx,
                            secIdx,
                            subIdx
                          );
                          return (
                            <div key={sub.id} className="space-y-1.5 pt-1">
                              <div
                                style={{
                                  fontSize: `${formatConfig.fontSizePt}pt`,
                                }}
                                className="font-bold"
                              >
                                {subPrefix} {sub.title}
                              </div>
                              <RenderBlocks
                                blocks={sub.blocks}
                                paper={paper}
                              />
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </A4Sheet>
            );
          })}

          {/* BIBLIOGRAPHY SHEET */}
          {bibliography.includeDaftarPustaka && (
            <A4Sheet
              paper={paper}
              anchorId="daftar-pustaka"
              isActive={activeAnchor === "daftar-pustaka"}
              showGuides={showGuides}
              sheetMeta={`DAFTAR PUSTAKA — AWAL DI TENGAH BAWAH${
                formatConfig.pageNumberMode === "academic-standard"
                  ? " · LANJUTAN DI KANAN ATAS"
                  : ""
              }`}
              pageNumberTopRightHint={
                formatConfig.pageNumberMode === "academic-standard"
                  ? "[Lanjutan: Kanan Atas]"
                  : undefined
              }
              pageNumberBottomCenter={String(chapters.length + 1)}
            >
              <div className="mb-6 text-center text-[13pt] font-bold uppercase">
                {bibliography.title || "DAFTAR PUSTAKA"}
              </div>
              {sortedBib.length > 0 ? (
                <div
                  style={{ fontSize: `${formatConfig.fontSizePt}pt` }}
                  className="space-y-3"
                >
                  {sortedBib.map((entry) => (
                    <p
                      key={entry.id}
                      style={{
                        paddingLeft: "1.27cm",
                        textIndent: "-1.27cm",
                        textAlign: "left",
                        lineHeight: 1.25,
                      }}
                    >
                      <FormattedInline text={entry.text} />
                    </p>
                  ))}
                </div>
              ) : (
                <div className="text-center text-zinc-300">
                  Belum ada referensi yang ditambahkan
                </div>
              )}
            </A4Sheet>
          )}
        </div>
      </div>
    </div>
  );
}

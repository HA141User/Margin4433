"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import {
  FileUp,
  ChevronDown,
  FilePlus2,
  BookOpenCheck,
  FileText,
  FileType2,
  AlertTriangle,
} from "lucide-react";
import { PageSetupPopover } from "@/components/FormatSettingsBar";
import { PaperPreview } from "@/components/PaperPreview";
import {
  SectionAnchorId,
  SectionEditor,
} from "@/components/SectionEditor";
import {
  createBlankPaper,
  createSamplePaper,
  isPaperSubstantiallyEmpty,
  sanitizeLoadedPaper,
} from "@/lib/samplePaper";
import { PaperDocument } from "@/types/paper";

const LazyImportModal = dynamic(
  () => import("@/components/ImportModal").then((m) => m.ImportModal),
  { ssr: false }
);

const STORAGE_KEY = "automakalah_draft_v2";

function makeSafeFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "makalah-resmi";
}

function loadInitialDraft(): PaperDocument {
  if (typeof window === "undefined") {
    return createBlankPaper();
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const validated = sanitizeLoadedPaper(JSON.parse(saved));
      if (validated) {
        return validated;
      }
    }
  } catch {
    // Ignore corrupt JSON
  }
  return createBlankPaper();
}

const emptySubscribe = () => () => {};

export default function HomePage() {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!isClient) {
    return (
      <div className="flex h-screen items-center justify-center bg-zinc-50 font-mono text-xs text-zinc-400">
        MEMUAT RUANG KERJA...
      </div>
    );
  }

  return <PaperWorkbench />;
}

function PaperWorkbench() {
  const [paper, setPaper] = useState<PaperDocument>(() => loadInitialDraft());
  const [activeAnchor, setActiveAnchor] = useState<SectionAnchorId>("cover");
  const [showSetupPopover, setShowSetupPopover] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showDocMenu, setShowDocMenu] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [dismissedBanner, setDismissedBanner] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<"editor" | "preview">("editor");
  const [exportingType, setExportingType] = useState<"docx" | "pdf" | null>(
    null
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const docMenuRef = useRef<HTMLDivElement | null>(null);
  const exportRef = useRef<HTMLDivElement | null>(null);

  const updatePaper = (next: PaperDocument) => {
    setPaper(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setStorageWarning(null);
    } catch {
      setStorageWarning(
        "Penyimpanan draf otomatis di browser penuh (ukuran gambar terlalu besar). Ekspor naskah Anda ke .docx/.pdf agar tidak hilang saat halaman dimuat ulang."
      );
    }
  };

  useEffect(() => {
    if (!showExportMenu && !showDocMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
      if (
        docMenuRef.current &&
        !docMenuRef.current.contains(e.target as Node)
      ) {
        setShowDocMenu(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [showExportMenu, showDocMenu]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const handleDownloadDocx = async () => {
    setShowExportMenu(false);
    setExportingType("docx");
    try {
      const [{ generateDocxBlob }, { saveAs }] = await Promise.all([
        import("@/lib/exporters/docxExporter"),
        import("file-saver"),
      ]);
      const blob = await generateDocxBlob(paper);
      saveAs(blob, `${makeSafeFilename(paper.cover.title)}.docx`);
      showToast("Berhasil mengekspor dokumen .docx");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal mengekspor dokumen .docx"
      );
    } finally {
      setExportingType(null);
    }
  };

  const handleDownloadPdf = async () => {
    setShowExportMenu(false);
    setExportingType("pdf");
    try {
      const [{ generatePdfBlob }, { saveAs }] = await Promise.all([
        import("@/lib/exporters/pdfExporter"),
        import("file-saver"),
      ]);
      const blob = await generatePdfBlob(paper);
      saveAs(blob, `${makeSafeFilename(paper.cover.title)}.pdf`);
      showToast("Berhasil mengekspor dokumen cetak .pdf");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal mengekspor dokumen .pdf"
      );
    } finally {
      setExportingType(null);
    }
  };

  const handleNewBlankPaper = () => {
    setShowDocMenu(false);
    if (!isPaperSubstantiallyEmpty(paper)) {
      const ok = window.confirm(
        "Kosongkan seluruh naskah saat ini dan mulai dari kerangka baru?"
      );
      if (!ok) return;
    }
    updatePaper(createBlankPaper());
    setActiveAnchor("cover");
    setDismissedBanner(false);
    showToast("Kerangka makalah baru siap diisi");
  };

  const handleLoadSamplePaper = () => {
    setShowDocMenu(false);
    if (!isPaperSubstantiallyEmpty(paper)) {
      const ok = window.confirm(
        "Ganti isi naskah saat ini dengan contoh makalah lengkap?"
      );
      if (!ok) return;
    }
    updatePaper(createSamplePaper());
    setActiveAnchor("cover");
    showToast("Contoh makalah lengkap berhasil dimuat");
  };

  const isBlank = isPaperSubstantiallyEmpty(paper);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-zinc-50">
      {/* Compact Precision Header (Single 48px Bar) */}
      <header className="z-30 flex h-12 shrink-0 items-center justify-between border-b border-zinc-200 bg-white px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded bg-zinc-900 font-mono text-[11px] font-bold text-white select-none">
              M
            </div>
            <span className="text-sm font-semibold tracking-tight text-zinc-900">
              AutoMakalah
            </span>
          </div>

          <span className="hidden h-4 w-px bg-zinc-200 md:block" />

          <span className="hidden max-w-xs truncate text-xs text-zinc-400 md:block">
            {paper.cover.title.trim() || "Draf Makalah Baru"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Document Menu */}
          <div ref={docMenuRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={showDocMenu}
              onClick={() => setShowDocMenu((v) => !v)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50"
            >
              <span>Dokumen</span>
              <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
            </button>

            {showDocMenu && (
              <div
                role="menu"
                className="absolute right-0 top-10 z-50 w-60 rounded-lg border border-zinc-200 bg-white p-1.5 shadow-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleNewBlankPaper}
                  className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition hover:bg-zinc-100"
                >
                  <FilePlus2 className="mt-0.5 h-4 w-4 shrink-0 text-zinc-700" />
                  <div>
                    <div className="text-xs font-semibold text-zinc-900">
                      Dokumen Baru (Kosong)
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Mulai bersih dengan kerangka BAB I–III
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLoadSamplePaper}
                  className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition hover:bg-zinc-100"
                >
                  <BookOpenCheck className="mt-0.5 h-4 w-4 shrink-0 text-zinc-700" />
                  <div>
                    <div className="text-xs font-semibold text-zinc-900">
                      Muat Contoh Lengkap
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Isi contoh makalah jadi untuk uji coba
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50"
          >
            <FileUp className="h-3.5 w-3.5 text-zinc-500" />
            <span>Impor Naskah</span>
          </button>

          <PageSetupPopover
            config={paper.formatConfig}
            isOpen={showSetupPopover}
            onToggle={() => setShowSetupPopover((v) => !v)}
            onClose={() => setShowSetupPopover(false)}
            onChange={(nextConfig) =>
              updatePaper({ ...paper, formatConfig: nextConfig })
            }
          />

          {/* Unified Export Button */}
          <div ref={exportRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={showExportMenu}
              disabled={exportingType !== null}
              onClick={() => setShowExportMenu((v) => !v)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-900 px-3 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
            >
              <span>
                {exportingType === "pdf"
                  ? "Merender PDF..."
                  : exportingType === "docx"
                    ? "Menyusun DOCX..."
                    : "Ekspor"}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
            </button>

            {showExportMenu && (
              <div
                role="menu"
                className="absolute right-0 top-10 z-50 w-64 rounded-lg border border-zinc-200 bg-white p-1.5 shadow-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleDownloadPdf}
                  className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition hover:bg-zinc-100"
                >
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-zinc-700" />
                  <div>
                    <div className="text-xs font-semibold text-zinc-900">
                      Dokumen Cetak (.pdf)
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Siap kumpul, Daftar Isi & halaman akurat
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={handleDownloadDocx}
                  className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition hover:bg-zinc-100"
                >
                  <FileType2 className="mt-0.5 h-4 w-4 shrink-0 text-zinc-700" />
                  <div>
                    <div className="text-xs font-semibold text-zinc-900">
                      Microsoft Word (.docx)
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Multi-section OOXML, dapat diedit ulang
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Persistent Autosave Quota Alert */}
      {storageWarning && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>{storageWarning}</span>
          </div>
        </div>
      )}

      {/* Mobile Pane Switcher */}
      <div className="flex border-b border-zinc-200 bg-zinc-100 p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane("editor")}
          className={`flex-1 rounded py-1 text-xs font-medium ${
            mobilePane === "editor"
              ? "bg-white text-zinc-900 shadow-2xs"
              : "text-zinc-500"
          }`}
        >
          Editor Naskah
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("preview")}
          className={`flex-1 rounded py-1 text-xs font-medium ${
            mobilePane === "preview"
              ? "bg-white text-zinc-900 shadow-2xs"
              : "text-zinc-500"
          }`}
        >
          Pratinjau Cetak A4
        </button>
      </div>

      {/* True 2-Pane Split Workbench */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <main
          className={`min-h-0 flex-1 overflow-hidden lg:block lg:w-1/2 ${
            mobilePane === "preview" ? "hidden" : "block"
          }`}
        >
          <SectionEditor
            paper={paper}
            activeAnchor={activeAnchor}
            onSelectAnchor={setActiveAnchor}
            onChangePaper={updatePaper}
            isBlankBannerVisible={isBlank && !dismissedBanner}
            onDismissBlankBanner={() => setDismissedBanner(true)}
            onOpenImportModal={() => setShowImportModal(true)}
            onLoadSamplePaper={handleLoadSamplePaper}
          />
        </main>

        <section
          className={`min-h-0 w-full border-l border-zinc-200 lg:block lg:w-1/2 ${
            mobilePane === "preview" ? "block" : "hidden"
          }`}
        >
          <PaperPreview paper={paper} activeAnchor={activeAnchor} />
        </section>
      </div>

      {/* Lazy Import Modal */}
      {showImportModal && (
        <LazyImportModal
          isOpen={showImportModal}
          onClose={() => setShowImportModal(false)}
          currentFormatConfig={paper.formatConfig}
          onApplyImportedPaper={(importedPaper) => {
            updatePaper(importedPaper);
            setActiveAnchor("cover");
            showToast("Naskah berhasil dipetakan ke ruang kerja");
          }}
        />
      )}

      {toastMsg && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 rounded-md border border-zinc-800 bg-zinc-900 px-3.5 py-2 font-mono text-xs text-zinc-100 shadow-lg"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { Upload, FileText, AlertTriangle, X, ArrowRight } from "lucide-react";
import { parseDocxBufferToPaper } from "@/lib/parser/docxImporter";
import { parseRawTextToPaper } from "@/lib/parser/textClassifier";
import { SAMPLE_MESSY_RAW_TEXT } from "@/lib/samplePaper";
import { FormatConfig, PaperDocument, ParseReport } from "@/types/paper";

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentFormatConfig: FormatConfig;
  onApplyImportedPaper: (paper: PaperDocument) => void;
}

export function ImportModal({
  isOpen,
  onClose,
  currentFormatConfig,
  onApplyImportedPaper,
}: ImportModalProps) {
  const [activeTab, setActiveTab] = useState<"docx" | "raw">("docx");
  const [rawText, setRawText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parsedResult, setParsedResult] = useState<{
    paper: PaperDocument;
    report: ParseReport;
  } | null>(null);

  const resetModalState = () => {
    setParsedResult(null);
    setRawText("");
    setFileName(null);
    setErrorMsg(null);
    setIsParsing(false);
    setIsDragging(false);
  };

  const handleClose = () => {
    resetModalState();
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        resetModalState();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleDocxFile = async (file: File) => {
    setErrorMsg(null);
    setParsedResult(null);
    setFileName(file.name);

    if (!file.name.toLowerCase().endsWith(".docx")) {
      setErrorMsg("Pilih file berformat .docx (Microsoft Word / Google Docs).");
      return;
    }

    setIsParsing(true);
    try {
      const ab = await file.arrayBuffer();
      const res = await parseDocxBufferToPaper(ab, currentFormatConfig);
      setParsedResult(res);
    } catch (err) {
      setParsedResult(null);
      setErrorMsg(
        err instanceof Error
          ? `Gagal membaca file .docx: ${err.message}`
          : "Gagal membaca file .docx."
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleParseRawText = (textToParse = rawText) => {
    setErrorMsg(null);
    setParsedResult(null);
    if (!textToParse.trim()) {
      setErrorMsg("Tempel teks naskah terlebih dahulu.");
      return;
    }
    const res = parseRawTextToPaper(textToParse, currentFormatConfig);
    setParsedResult(res);
  };

  const handleLoadSample = () => {
    setActiveTab("raw");
    setErrorMsg(null);
    setRawText(SAMPLE_MESSY_RAW_TEXT);
    const res = parseRawTextToPaper(SAMPLE_MESSY_RAW_TEXT, currentFormatConfig);
    setParsedResult(res);
  };

  const handleConfirmApply = () => {
    if (!parsedResult) return;
    const paperToApply = parsedResult.paper;
    resetModalState();
    onApplyImportedPaper(paperToApply);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4 backdrop-blur-[2px]"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5">
          <div>
            <h2
              id="import-modal-title"
              className="text-sm font-semibold text-zinc-900"
            >
              Impor & Pemetaan Struktur Naskah
            </h2>
            <p className="text-xs text-zinc-500">
              Deteksi deterministik untuk Sampul, Kata Pengantar, BAB, Sub-bab,
              dan Daftar Pustaka.
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup modal impor"
            onClick={handleClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Bar */}
        <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-5 py-2">
          <div
            role="tablist"
            aria-label="Metode impor naskah"
            className="inline-flex rounded-md border border-zinc-200 bg-white p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "docx"}
              onClick={() => {
                setActiveTab("docx");
                setErrorMsg(null);
                setParsedResult(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition ${
                activeTab === "docx"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              File .docx
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "raw"}
              onClick={() => {
                setActiveTab("raw");
                setErrorMsg(null);
                setParsedResult(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition ${
                activeTab === "raw"
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Teks Mentah
            </button>
          </div>

          <button
            type="button"
            onClick={handleLoadSample}
            className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
          >
            Muat Contoh Naskah Mentah
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {activeTab === "docx" ? (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!isDragging) setIsDragging(true);
              }}
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragging(false);
                const droppedFile = e.dataTransfer.files?.[0];
                if (droppedFile) {
                  handleDocxFile(droppedFile);
                }
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-6 py-9 text-center transition ${
                isDragging
                  ? "border-zinc-900 bg-zinc-100"
                  : "border-zinc-300 bg-zinc-50/70 hover:border-zinc-500 hover:bg-zinc-50"
              }`}
            >
              <Upload className="mb-2.5 h-6 w-6 text-zinc-500" />
              <span className="text-xs font-semibold text-zinc-800">
                {fileName
                  ? fileName
                  : "Pilih dokumen .docx atau seret ke area ini"}
              </span>
              <span className="mt-1 font-mono text-[11px] text-zinc-400">
                OOXML (.docx) • Heading, Paragraf, Daftar, Tabel, Gambar
              </span>
              <input
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) handleDocxFile(f);
                }}
                className="hidden"
              />
            </label>
          ) : (
            <div className="space-y-2">
              <textarea
                rows={8}
                aria-label="Teks mentah makalah"
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  if (parsedResult) setParsedResult(null);
                }}
                placeholder={`Tempel draf teks makalah di sini...\n\nMAKALAH\nJUDUL MAKALAH\nDisusun Oleh:\nNama (NIM)\n\nBAB I PENDAHULUAN\nA. Latar Belakang\n...`}
                className="w-full rounded-md border border-zinc-300 bg-zinc-50/40 p-3 font-mono text-xs leading-relaxed text-zinc-800 focus:border-zinc-900 focus:bg-white focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handleParseRawText()}
                  className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                >
                  Analisis Struktur Teks
                </button>
              </div>
            </div>
          )}

          {isParsing && (
            <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3 text-center font-mono text-xs text-zinc-600">
              Memindai struktur dokumen...
            </div>
          )}

          {errorMsg && (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          {parsedResult && (
            <div className="space-y-3 rounded-md border border-zinc-200 bg-zinc-50 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-900">
                  Hasil Pemetaan Struktur
                </span>
                <span className="font-mono text-[11px] text-zinc-500">
                  SIAP DITERAPKAN
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 border-y border-zinc-200 py-2.5 font-mono text-xs">
                <div>
                  <div className="text-[10px] text-zinc-400">SAMPUL</div>
                  <div className="font-semibold text-zinc-900">
                    {parsedResult.report.detectedCoverFields.length} field
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-400">PENGANTAR</div>
                  <div className="font-semibold text-zinc-900">
                    {parsedResult.report.hasKataPengantar ? "Ada" : "Default"}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-400">STRUKTUR BAB</div>
                  <div className="font-semibold text-zinc-900">
                    {parsedResult.report.chapterCount} Bab /{" "}
                    {parsedResult.report.subSectionCount} Sub
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-400">PUSTAKA</div>
                  <div className="font-semibold text-zinc-900">
                    {parsedResult.report.bibliographyCount} item
                  </div>
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <div className="truncate font-semibold text-zinc-900">
                  {parsedResult.paper.cover.title}
                </div>
                {parsedResult.paper.chapters.map((ch, idx) => (
                  <div key={ch.id} className="flex gap-2 text-zinc-600">
                    <span className="w-14 shrink-0 font-mono text-[11px] text-zinc-400">
                      BAB {idx + 1}
                    </span>
                    <span className="truncate">
                      <strong className="font-medium text-zinc-800">
                        {ch.title}
                      </strong>
                      {ch.sections.length > 0 &&
                        ` — ${ch.sections.map((s) => s.title).join(", ")}`}
                    </span>
                  </div>
                ))}
              </div>

              {parsedResult.report.warnings.length > 0 && (
                <div className="space-y-1 rounded border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                  {parsedResult.report.warnings.map((w, idx) => (
                    <div key={idx} className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-5 py-3">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-md border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={!parsedResult}
            onClick={handleConfirmApply}
            className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-35"
          >
            Muat ke Ruang Kerja
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

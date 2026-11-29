"use client";

import React, { useEffect, useRef } from "react";
import { SlidersHorizontal, Check } from "lucide-react";
import { FORMAT_PRESETS } from "@/lib/presets";
import { FormatConfig, PresetId } from "@/types/paper";

interface PageSetupPopoverProps {
  config: FormatConfig;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onChange: (next: FormatConfig) => void;
}

export function PageSetupPopover({
  config,
  isOpen,
  onToggle,
  onClose,
  onChange,
}: PageSetupPopoverProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [isOpen, onClose]);

  const handlePresetSelect = (presetId: PresetId) => {
    if (presetId === "custom") {
      onChange({ ...config, presetId: "custom" });
      return;
    }
    const found = FORMAT_PRESETS.find((p) => p.id === presetId);
    if (found) {
      onChange({
        ...config,
        presetId: found.id,
        marginsCm: { ...found.marginsCm },
        fontSizePt: found.fontSizePt,
        lineSpacing: found.lineSpacing,
        firstLineIndentCm: found.firstLineIndentCm,
      });
    }
  };

  const handleMarginChange = (
    side: keyof FormatConfig["marginsCm"],
    val: number
  ) => {
    const clamped = Number.isFinite(val) ? Math.max(1, Math.min(6, val)) : 3;
    onChange({
      ...config,
      presetId: "custom",
      marginsCm: {
        ...config.marginsCm,
        [side]: clamped,
      },
    });
  };

  const marginSummary = `${config.marginsCm.left}-${config.marginsCm.top}-${config.marginsCm.right}-${config.marginsCm.bottom}`;
  const subLabel =
    config.numberingStyle === "alpha-numeric" ? "A/1/a" : "1.1/1.1.1";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={onToggle}
        className={`inline-flex h-8 items-center gap-2 rounded-md border px-2.5 text-xs transition ${
          isOpen
            ? "border-zinc-900 bg-zinc-900 text-white"
            : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-300 hover:bg-zinc-100"
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        <span className="font-medium">Aturan Kertas</span>
        <span
          className={`hidden rounded px-1.5 py-0.5 font-mono text-[11px] sm:inline ${
            isOpen ? "bg-zinc-800 text-zinc-200" : "bg-white text-zinc-600 ring-1 ring-zinc-200/80"
          }`}
        >
          {marginSummary}cm · {config.fontSizePt}pt · {config.lineSpacing}× · {subLabel}
        </span>
      </button>

      {isOpen && (
        <div className="absolute right-0 top-10 z-50 w-96 rounded-lg border border-zinc-200 bg-white p-4 shadow-xl">
          <div className="mb-3 flex items-center justify-between border-b border-zinc-100 pb-2.5">
            <div>
              <div className="text-xs font-semibold text-zinc-900">
                Spesifikasi Tata Letak Makalah
              </div>
              <div className="text-[11px] text-zinc-500">
                Diterapkan serentak ke Editor dan Dokumen Microsoft Word (.docx)
              </div>
            </div>
            <span className="font-mono text-[10px] font-medium text-zinc-400">
              A4 · TNR
            </span>
          </div>

          <div className="space-y-4 text-xs">
            {/* Presets */}
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-zinc-500">
                Preset Margin Kampus
              </label>
              <div className="space-y-1">
                {FORMAT_PRESETS.map((p) => {
                  const active = config.presetId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handlePresetSelect(p.id)}
                      className={`flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left transition ${
                        active
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                      }`}
                    >
                      <span className="font-medium">{p.name}</span>
                      {active && <Check className="h-3.5 w-3.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 Margin Inputs */}
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-zinc-500">
                Margin Kertas (cm) — Kiri · Atas · Kanan · Bawah
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ["left", "Kiri"],
                    ["top", "Atas"],
                    ["right", "Kanan"],
                    ["bottom", "Bawah"],
                  ] as const
                ).map(([key, label]) => (
                  <div
                    key={key}
                    className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1"
                  >
                    <div className="text-[10px] text-zinc-400">{label}</div>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      max="6"
                      value={config.marginsCm[key]}
                      onChange={(e) =>
                        handleMarginChange(key, parseFloat(e.target.value))
                      }
                      className="w-full bg-transparent font-mono text-xs font-semibold text-zinc-900 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Sub-chapter Numbering */}
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-zinc-500">
                Sistem Penomoran Sub-Bab
              </label>
              <div className="grid grid-cols-2 gap-1.5 rounded-md border border-zinc-200 bg-zinc-100 p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...config, numberingStyle: "alpha-numeric" })
                  }
                  className={`rounded py-1.5 font-mono text-[11px] font-medium transition ${
                    config.numberingStyle === "alpha-numeric"
                      ? "bg-white text-zinc-900 shadow-2xs"
                      : "text-zinc-500 hover:text-zinc-900"
                  }`}
                >
                  A. → 1. (Klasik)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...config, numberingStyle: "decimal" })
                  }
                  className={`rounded py-1.5 font-mono text-[11px] font-medium transition ${
                    config.numberingStyle === "decimal"
                      ? "bg-white text-zinc-900 shadow-2xs"
                      : "text-zinc-500 hover:text-zinc-900"
                  }`}
                >
                  1.1 → 1.1.1 (Desimal)
                </button>
              </div>
            </div>

            {/* Chapter & Typography Row */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-500">
                  Label Bab
                </label>
                <select
                  value={config.chapterNumberType}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      chapterNumberType: e.target
                        .value as FormatConfig["chapterNumberType"],
                    })
                  }
                  className="w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-[11px] text-zinc-800 focus:border-zinc-900 focus:bg-white focus:outline-none"
                >
                  <option value="roman">BAB I</option>
                  <option value="arabic">BAB 1</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-500">
                  Spasi Baris
                </label>
                <select
                  value={config.lineSpacing}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      lineSpacing: Number(
                        e.target.value
                      ) as FormatConfig["lineSpacing"],
                    })
                  }
                  className="w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-[11px] text-zinc-800 focus:border-zinc-900 focus:bg-white focus:outline-none"
                >
                  <option value={1.15}>1.15×</option>
                  <option value={1.5}>1.5× (Resmi)</option>
                  <option value={2.0}>2.0×</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-500">
                  Ukuran Font
                </label>
                <select
                  value={config.fontSizePt}
                  onChange={(e) =>
                    onChange({ ...config, fontSizePt: Number(e.target.value) })
                  }
                  className="w-full rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1.5 font-mono text-[11px] text-zinc-800 focus:border-zinc-900 focus:bg-white focus:outline-none"
                >
                  <option value={11}>11 pt</option>
                  <option value={12}>12 pt</option>
                </select>
              </div>
            </div>

            {/* Page Number Position */}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-500">
                Aturan Posisi Nomor Halaman Isi
              </label>
              <select
                value={config.pageNumberMode}
                onChange={(e) =>
                  onChange({
                    ...config,
                    pageNumberMode: e.target
                      .value as FormatConfig["pageNumberMode"],
                  })
                }
                className="w-full rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-800 focus:border-zinc-900 focus:bg-white focus:outline-none"
              >
                <option value="academic-standard">
                  Kanan Atas (Halaman Awal Bab di Tengah Bawah)
                </option>
                <option value="bottom-center">
                  Tengah Bawah di Seluruh Halaman
                </option>
              </select>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

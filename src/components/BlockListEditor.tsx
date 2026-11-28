"use client";

import React, { useEffect, useLayoutEffect, useRef } from "react";
import {
  Plus,
  Trash2,
  List,
  ListOrdered,
  Table as TableIcon,
  Image as ImageIcon,
} from "lucide-react";
import { createId } from "@/lib/presets";
import { ContentBlock, ParagraphBlock } from "@/types/paper";

interface AutoTextareaProps {
  value: string;
  placeholder?: string;
  indent?: boolean;
  inputRef?: (el: HTMLTextAreaElement | null) => void;
  onChange: (val: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onFocus?: () => void;
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

function AutoTextarea({
  value,
  placeholder,
  indent,
  inputRef,
  onChange,
  onKeyDown,
  onFocus,
}: AutoTextareaProps) {
  const localRef = useRef<HTMLTextAreaElement | null>(null);

  useIsomorphicLayoutEffect(() => {
    const el = localRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.max(28, el.scrollHeight)}px`;
  }, [value]);

  return (
    <textarea
      ref={(node) => {
        localRef.current = node;
        inputRef?.(node);
      }}
      rows={1}
      value={value}
      onFocus={onFocus}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      style={{
        textIndent: indent ? "1.75rem" : "0",
      }}
      className="block w-full resize-none overflow-hidden bg-transparent text-[14.5px] leading-[1.75] text-zinc-800 placeholder:indent-0 placeholder:text-zinc-300 focus:outline-none"
    />
  );
}

interface BlockListEditorProps {
  blocks: ContentBlock[];
  onChange: (next: ContentBlock[]) => void;
  onPromoteParagraphToSubSection?: (blockIndex: number, text: string) => void;
  onFocusBlock?: () => void;
  emptyPlaceholder?: string;
}

export function BlockListEditor({
  blocks,
  onChange,
  onPromoteParagraphToSubSection,
  onFocusBlock,
  emptyPlaceholder = "Mulai ketik isi paragraf di sini...",
}: BlockListEditorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const blockRefs = useRef<Record<string, HTMLTextAreaElement | HTMLInputElement | null>>({});
  const pendingFocus = useRef<{ id: string; cursor: number } | null>(null);

  useEffect(() => {
    if (!pendingFocus.current) return;
    const { id, cursor } = pendingFocus.current;
    const el = blockRefs.current[id];
    if (el) {
      el.focus();
      if ("setSelectionRange" in el) {
        const pos = Math.min(cursor, el.value.length);
        el.setSelectionRange(pos, pos);
      }
      pendingFocus.current = null;
    }
  }, [blocks]);

  const updateBlock = (idx: number, updated: ContentBlock) => {
    const next = [...blocks];
    next[idx] = updated;
    onChange(next);
  };

  const removeBlock = (idx: number) => {
    onChange(blocks.filter((_, i) => i !== idx));
  };

  const handleParagraphKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    idx: number,
    block: ParagraphBlock
  ) => {
    const el = e.currentTarget;

    // Enter -> Split into a new seamless paragraph block right below
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const start = el.selectionStart ?? block.text.length;
      const end = el.selectionEnd ?? block.text.length;
      const before = block.text.slice(0, start);
      const after = block.text.slice(end);

      const newBlock: ParagraphBlock = {
        id: createId("p"),
        type: "paragraph",
        text: after,
        indent: block.indent,
      };

      const next = [...blocks];
      next[idx] = { ...block, text: before };
      next.splice(idx + 1, 0, newBlock);
      pendingFocus.current = { id: newBlock.id, cursor: 0 };
      onChange(next);
      return;
    }

    // Backspace at very start -> Merge into previous paragraph or remove empty block
    if (
      e.key === "Backspace" &&
      el.selectionStart === 0 &&
      el.selectionEnd === 0
    ) {
      if (idx > 0 && blocks[idx - 1].type === "paragraph") {
        e.preventDefault();
        const prev = blocks[idx - 1] as ParagraphBlock;
        const joinPos = prev.text.length;
        const mergedText =
          prev.text && block.text
            ? `${prev.text}${prev.text.endsWith(" ") ? "" : ""}${block.text}`
            : prev.text + block.text;
        const next = [...blocks];
        next[idx - 1] = { ...prev, text: mergedText };
        next.splice(idx, 1);
        pendingFocus.current = { id: prev.id, cursor: joinPos };
        onChange(next);
        return;
      }
      if (block.text === "" && blocks.length > 1) {
        e.preventDefault();
        removeBlock(idx);
      }
    }
  };

  const addParagraph = () => {
    const newBlock: ParagraphBlock = {
      id: createId("p"),
      type: "paragraph",
      text: "",
      indent: true,
    };
    pendingFocus.current = { id: newBlock.id, cursor: 0 };
    onChange([...blocks, newBlock]);
  };

  const addList = (ordered: boolean) => {
    const id = createId("list");
    pendingFocus.current = { id: `${id}_0`, cursor: 0 };
    onChange([...blocks, { id, type: "list", ordered, items: [""] }]);
  };

  const addTable = () => {
    onChange([
      ...blocks,
      {
        id: createId("tbl"),
        type: "table",
        headers: ["Kolom 1", "Kolom 2"],
        rows: [["", ""]],
        caption: "Tabel 1. Judul Tabel",
      },
    ]);
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onChange([
          ...blocks,
          {
            id: createId("img"),
            type: "image",
            dataUrl: reader.result,
            caption: "Gambar 1. Keterangan Gambar",
            widthCm: 10,
          },
        ]);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div className="space-y-2" onFocus={onFocusBlock}>
      {blocks.length === 0 && (
        <button
          type="button"
          onClick={addParagraph}
          className="block w-full py-1.5 text-left text-[14px] text-zinc-400 hover:text-zinc-600"
        >
          {emptyPlaceholder}
        </button>
      )}

      {blocks.map((block, idx) => (
        <div key={block.id} className="group relative flex items-start gap-3">
          {/* Left Precision Gutter */}
          <div className="w-11 shrink-0 pt-1.5 text-right font-mono text-[10px] text-zinc-300 select-none opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
            {block.type === "paragraph"
              ? "¶"
              : block.type === "list"
                ? block.ordered
                  ? "1..n"
                  : "list"
                : block.type === "table"
                  ? "tbl"
                  : "img"}
          </div>

          {/* Main Seamless Content Column */}
          <div className="min-w-0 flex-1">
            {block.type === "paragraph" && (
              <div className="relative">
                <AutoTextarea
                  value={block.text}
                  indent={block.indent !== false}
                  placeholder={
                    idx === 0
                      ? "Tulis isi paragraf... (Tekan Enter untuk paragraf baru, gunakan *miring* atau **tebal**)"
                      : "Lanjutkan paragraf..."
                  }
                  inputRef={(el) => {
                    blockRefs.current[block.id] = el;
                  }}
                  onChange={(val) => updateBlock(idx, { ...block, text: val })}
                  onKeyDown={(e) => handleParagraphKeyDown(e, idx, block)}
                />

                {/* Subtle Inline Hover Micro-Bar */}
                <div className="absolute -top-2.5 right-0 hidden items-center gap-1 rounded border border-zinc-200 bg-white px-1.5 py-0.5 shadow-2xs group-hover:flex group-focus-within:flex">
                  <button
                    type="button"
                    onClick={() =>
                      updateBlock(idx, {
                        ...block,
                        indent: block.indent === false ? true : false,
                      })
                    }
                    className={`px-1 font-mono text-[10px] ${
                      block.indent !== false
                        ? "font-semibold text-zinc-800"
                        : "text-zinc-400 hover:text-zinc-700"
                    }`}
                    title="Toggle indentasi baris pertama (1,27 cm)"
                  >
                    ⇥ Indent
                  </button>

                  {onPromoteParagraphToSubSection &&
                    block.text.trim().length > 0 &&
                    block.text.trim().length < 95 && (
                      <button
                        type="button"
                        onClick={() =>
                          onPromoteParagraphToSubSection(idx, block.text.trim())
                        }
                        className="border-l border-zinc-200 pl-1.5 font-mono text-[10px] font-medium text-zinc-600 hover:text-zinc-950"
                        title="Jadikan baris ini judul Sub-Bab"
                      >
                        → Sub-Bab
                      </button>
                    )}

                  {blocks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeBlock(idx)}
                      className="border-l border-zinc-200 pl-1 text-zinc-400 hover:text-red-600"
                      title="Hapus blok"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Seamless List Block */}
            {block.type === "list" && (
              <div className="my-1 space-y-1 border-l border-zinc-200 pl-3">
                <div className="mb-1 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      updateBlock(idx, { ...block, ordered: !block.ordered })
                    }
                    className="font-mono text-[10px] text-zinc-400 hover:text-zinc-800"
                  >
                    {block.ordered
                      ? "Daftar Bernomor (klik ubah ke poin)"
                      : "Daftar Poin (klik ubah ke nomor)"}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBlock(idx)}
                    className="text-zinc-300 opacity-0 group-hover:opacity-100 hover:text-red-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>

                {block.items.map((item, itemIdx) => (
                  <div key={itemIdx} className="flex items-start gap-2">
                    <span className="w-5 shrink-0 pt-1 text-right font-mono text-xs text-zinc-400 select-none">
                      {block.ordered ? `${itemIdx + 1}.` : "•"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <AutoTextarea
                        value={item}
                        indent={false}
                        inputRef={(el) => {
                          blockRefs.current[`${block.id}_${itemIdx}`] = el;
                        }}
                        onChange={(val) => {
                          const nextItems = [...block.items];
                          nextItems[itemIdx] = val;
                          updateBlock(idx, { ...block, items: nextItems });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            const nextItems = [...block.items];
                            nextItems.splice(itemIdx + 1, 0, "");
                            pendingFocus.current = {
                              id: `${block.id}_${itemIdx + 1}`,
                              cursor: 0,
                            };
                            updateBlock(idx, { ...block, items: nextItems });
                          } else if (
                            e.key === "Backspace" &&
                            item === "" &&
                            block.items.length > 1
                          ) {
                            e.preventDefault();
                            const nextItems = block.items.filter(
                              (_, i) => i !== itemIdx
                            );
                            pendingFocus.current = {
                              id: `${block.id}_${Math.max(0, itemIdx - 1)}`,
                              cursor: 999,
                            };
                            updateBlock(idx, { ...block, items: nextItems });
                          }
                        }}
                        placeholder="Ketik butir lalu tekan Enter..."
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Precision Table Block */}
            {block.type === "table" && (
              <div className="my-2 rounded-md border border-zinc-200 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <input
                    type="text"
                    value={block.caption || ""}
                    onChange={(e) =>
                      updateBlock(idx, { ...block, caption: e.target.value })
                    }
                    placeholder="Judul tabel (mis. Tabel 1. Data Responden)"
                    className="flex-1 bg-transparent font-mono text-xs text-zinc-600 focus:text-zinc-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeBlock(idx)}
                    className="text-zinc-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr>
                        {block.headers.map((h, cIdx) => (
                          <th
                            key={cIdx}
                            className="border border-zinc-200 bg-zinc-50 p-1.5"
                          >
                            <input
                              type="text"
                              value={h}
                              onChange={(e) => {
                                const nextHeaders = [...block.headers];
                                nextHeaders[cIdx] = e.target.value;
                                updateBlock(idx, {
                                  ...block,
                                  headers: nextHeaders,
                                });
                              }}
                              className="w-full bg-transparent font-semibold text-zinc-900 focus:outline-none"
                            />
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.rows.map((row, rIdx) => (
                        <tr key={rIdx}>
                          {block.headers.map((_, cIdx) => (
                            <td key={cIdx} className="border border-zinc-200 p-1.5">
                              <input
                                type="text"
                                value={row[cIdx] || ""}
                                onChange={(e) => {
                                  const nextRows = block.rows.map((r) => [...r]);
                                  nextRows[rIdx][cIdx] = e.target.value;
                                  updateBlock(idx, { ...block, rows: nextRows });
                                }}
                                className="w-full bg-transparent text-zinc-700 focus:outline-none"
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-2 flex gap-2 font-mono text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      updateBlock(idx, {
                        ...block,
                        rows: [
                          ...block.rows,
                          Array(block.headers.length).fill(""),
                        ],
                      })
                    }
                    className="text-zinc-500 hover:text-zinc-900"
                  >
                    + Baris
                  </button>
                  <span className="text-zinc-300">·</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateBlock(idx, {
                        ...block,
                        headers: [
                          ...block.headers,
                          `Kolom ${block.headers.length + 1}`,
                        ],
                        rows: block.rows.map((r) => [...r, ""]),
                      })
                    }
                    className="text-zinc-500 hover:text-zinc-900"
                  >
                    + Kolom
                  </button>
                </div>
              </div>
            )}

            {/* Image Block */}
            {block.type === "image" && (
              <div className="my-2 rounded-md border border-zinc-200 bg-zinc-50/50 p-3">
                <div className="mb-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => removeBlock(idx)}
                    className="text-zinc-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={block.dataUrl}
                  alt={block.caption || ""}
                  className="mx-auto max-h-44 object-contain"
                />
                <div className="mt-2 flex items-center gap-3 border-t border-zinc-200/80 pt-2">
                  <input
                    type="text"
                    value={block.caption || ""}
                    onChange={(e) =>
                      updateBlock(idx, { ...block, caption: e.target.value })
                    }
                    placeholder="Keterangan gambar (mis. Gambar 1. Arsitektur Sistem)"
                    className="flex-1 bg-transparent text-xs text-zinc-700 focus:outline-none"
                  />
                  <label className="flex items-center gap-1 font-mono text-[11px] text-zinc-500">
                    <span>Lebar</span>
                    <input
                      type="number"
                      min={4}
                      max={14}
                      value={block.widthCm || 10}
                      onChange={(e) =>
                        updateBlock(idx, {
                          ...block,
                          widthCm: Number(e.target.value) || 10,
                        })
                      }
                      className="w-11 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-right text-zinc-800"
                    />
                    <span>cm</span>
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>
      ))}

      {/* Whisper-quiet Insert Strip */}
      <div className="flex items-center gap-3 pl-14 pt-1 text-[11px] text-zinc-400">
        <button
          type="button"
          onClick={addParagraph}
          className="inline-flex items-center gap-1 hover:text-zinc-800"
        >
          <Plus className="h-3 w-3" /> Paragraf
        </button>
        <button
          type="button"
          onClick={() => addList(true)}
          className="inline-flex items-center gap-1 hover:text-zinc-800"
        >
          <ListOrdered className="h-3 w-3" /> Nomor
        </button>
        <button
          type="button"
          onClick={() => addList(false)}
          className="inline-flex items-center gap-1 hover:text-zinc-800"
        >
          <List className="h-3 w-3" /> Poin
        </button>
        <button
          type="button"
          onClick={addTable}
          className="inline-flex items-center gap-1 hover:text-zinc-800"
        >
          <TableIcon className="h-3 w-3" /> Tabel
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1 hover:text-zinc-800"
        >
          <ImageIcon className="h-3 w-3" /> Gambar
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg"
          onChange={handleImageSelect}
          className="hidden"
        />
      </div>
    </div>
  );
}

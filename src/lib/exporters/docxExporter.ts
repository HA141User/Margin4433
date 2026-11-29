import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  IParagraphStylePropertiesOptions,
  ISectionOptions,
  LeaderType,
  LevelFormat,
  NumberFormat,
  Packer,
  PageNumber,
  Paragraph,
  SectionType,
  Table,
  TableCell,
  TableOfContents,
  TableRow,
  TabStopDefinition,
  TabStopType,
  TextRun,
  WidthType,
} from "docx";
import { decodeDataUrlImage } from "@/lib/imageUtils";
import {
  cmToTwips,
  formatChapterLabel,
  formatSubSectionPrefix,
  normalizeListLevels,
  parseInlineRuns,
  sortBibliographyItems,
} from "@/lib/presets";
import { ContentBlock, PaperDocument } from "@/types/paper";

const FONT_FAMILY = "Times New Roman";

interface DocxRenderContext {
  nextOrderedListInstance: number;
}

function makeInlineTextRuns(
  text: string,
  sizeHalfPt: number,
  overrideBold?: boolean
): TextRun[] {
  return parseInlineRuns(text).map(
    (r) =>
      new TextRun({
        text: r.text,
        bold: overrideBold ?? r.bold,
        italics: r.italic,
        font: FONT_FAMILY,
        size: sizeHalfPt,
      })
  );
}

function noBorders() {
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  return {
    top: none,
    bottom: none,
    left: none,
    right: none,
    insideHorizontal: none,
    insideVertical: none,
  };
}

function renderContentBlocksToDocx(
  blocks: ContentBlock[],
  doc: PaperDocument,
  ctx: DocxRenderContext
): Array<Paragraph | Table> {
  const out: Array<Paragraph | Table> = [];
  const sizeHalfPt = doc.formatConfig.fontSizePt * 2;
  const lineTwips = Math.round(doc.formatConfig.lineSpacing * 240);
  const indentTwips = cmToTwips(doc.formatConfig.firstLineIndentCm);

  for (const block of blocks) {
    if (block.type === "paragraph") {
      if (!block.text.trim()) continue;
      const alignment =
        block.align === "center"
          ? AlignmentType.CENTER
          : block.align === "left"
            ? AlignmentType.LEFT
            : AlignmentType.JUSTIFIED;

      out.push(
        new Paragraph({
          alignment,
          spacing: { line: lineTwips, after: 120 },
          indent:
            block.indent !== false && alignment === AlignmentType.JUSTIFIED
              ? { firstLine: indentTwips }
              : undefined,
          children: makeInlineTextRuns(block.text, sizeHalfPt),
        })
      );
    } else if (block.type === "list") {
      const normalizedLevels = normalizeListLevels(
        block.items.length,
        block.levels
      );
      const entries = block.items
        .map((item, idx) => ({ item, level: normalizedLevels[idx] }))
        .filter((e) => e.item.trim().length > 0);
      if (entries.length === 0) continue;

      const instanceId = block.ordered
        ? ctx.nextOrderedListInstance++
        : undefined;

      entries.forEach(({ item, level }) => {
        out.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { line: lineTwips, after: 80 },
            numbering: {
              reference: block.ordered ? "makalah-ordered" : "makalah-bullet",
              level,
              ...(typeof instanceId === "number" ? { instance: instanceId } : {}),
            },
            children: makeInlineTextRuns(item, sizeHalfPt),
          })
        );
      });
    } else if (block.type === "table") {
      const showHeader = block.hasHeader !== false && block.headers.length > 0;
      const colCount = Math.max(
        showHeader ? block.headers.length : 0,
        ...block.rows.map((r) => r.length),
        1
      );
      const allRows: TableRow[] = [];
      if (showHeader) {
        allRows.push(
          new TableRow({
            tableHeader: true,
            children: Array.from(
              { length: colCount },
              (_, cIdx) =>
                new TableCell({
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 60, after: 60 },
                      children: makeInlineTextRuns(
                        block.headers[cIdx] || "",
                        sizeHalfPt,
                        true
                      ),
                    }),
                  ],
                })
            ),
          })
        );
      }
      for (const r of block.rows) {
        allRows.push(
          new TableRow({
            children: Array.from(
              { length: colCount },
              (_, cIdx) =>
                new TableCell({
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.LEFT,
                      spacing: { before: 60, after: 60 },
                      children: makeInlineTextRuns(r[cIdx] || "", sizeHalfPt),
                    }),
                  ],
                })
            ),
          })
        );
      }
      if (allRows.length > 0) {
        out.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: allRows,
          })
        );
        if (block.caption) {
          out.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 60, after: 160 },
              children: makeInlineTextRuns(`*${block.caption}*`, sizeHalfPt - 2),
            })
          );
        }
      }
    } else if (block.type === "image") {
      const decoded = decodeDataUrlImage(block.dataUrl);
      if (decoded) {
        const widthPx = Math.round(((block.widthCm || 10) / 2.54) * 96);
        const aspect = decoded.height / decoded.width;
        const heightPx = Math.max(1, Math.round(widthPx * aspect));
        out.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 120, after: block.caption ? 60 : 160 },
            children: [
              new ImageRun({
                type: decoded.type,
                data: decoded.bytes,
                transformation: { width: widthPx, height: heightPx },
              }),
            ],
          })
        );
        if (block.caption) {
          out.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 160 },
              children: makeInlineTextRuns(`*${block.caption}*`, sizeHalfPt - 2),
            })
          );
        }
      }
    }
  }

  return out;
}

export function buildDocxDocument(doc: PaperDocument): Document {
  const { cover, formatConfig, frontMatter, chapters, bibliography } = doc;
  const sizeHalfPt = formatConfig.fontSizePt * 2;
  const lineTwips = Math.round(formatConfig.lineSpacing * 240);
  const renderCtx: DocxRenderContext = { nextOrderedListInstance: 0 };

  const pageMargin = {
    top: cmToTwips(formatConfig.marginsCm.top),
    left: cmToTwips(formatConfig.marginsCm.left),
    bottom: cmToTwips(formatConfig.marginsCm.bottom),
    right: cmToTwips(formatConfig.marginsCm.right),
  };

  const pageSize = {
    width: cmToTwips(21.0),
    height: cmToTwips(29.7),
  };

  const contentWidthTwips =
    pageSize.width - pageMargin.left - pageMargin.right;
  const tocTabStops: TabStopDefinition[] = [
    {
      type: TabStopType.RIGHT,
      position: contentWidthTwips,
      leader: LeaderType.DOT,
    },
  ];
  const makeTocParagraphStyle = (
    opts: IParagraphStylePropertiesOptions & {
      readonly tabStops: readonly TabStopDefinition[];
    }
  ): IParagraphStylePropertiesOptions =>
    opts as IParagraphStylePropertiesOptions;

  const emptyHeader = new Header({ children: [] });
  const emptyFooter = new Footer({ children: [] });

  const makePageNumberParagraph = (
    align: (typeof AlignmentType)[keyof typeof AlignmentType]
  ) =>
    new Paragraph({
      alignment: align,
      children: [
        new TextRun({
          children: [PageNumber.CURRENT],
          font: FONT_FAMILY,
          size: sizeHalfPt,
        }),
      ],
    });

  // --- SECTION 1: COVER PAGE (adaptive vertical spacing, safe against Page-2 overflow) ---
  const coverChildren: Array<Paragraph | Table> = [];
  const validAuthors = cover.authors.filter(
    (a) => a.name.trim() || a.nim.trim()
  );
  const instLines = [
    cover.programStudy,
    cover.faculty,
    cover.university,
    cover.city,
    cover.year,
  ].filter((l) => l.trim().length > 0);

  const decodedCoverLogo = cover.logoDataUrl
    ? decodeDataUrlImage(cover.logoDataUrl)
    : null;
  let coverLogoW = 0;
  let coverLogoH = 0;
  if (decodedCoverLogo) {
    const logoSizeCm = cover.logoSizeCm ?? 5;
    const maxBoxPx = Math.round((logoSizeCm / 2.54) * 96);
    const scale = Math.min(
      maxBoxPx / decodedCoverLogo.width,
      maxBoxPx / decodedCoverLogo.height
    );
    coverLogoW = Math.max(1, Math.round(decodedCoverLogo.width * scale));
    coverLogoH = Math.max(1, Math.round(decodedCoverLogo.height * scale));
  }

  const availableCoverHeightTwips =
    pageSize.height - pageMargin.top - pageMargin.bottom;
  const estTitleLines = Math.max(
    1,
    Math.ceil((cover.title || "JUDUL MAKALAH").trim().length / 36)
  );
  const estSubLines = cover.subtitle.trim()
    ? Math.max(1, Math.ceil(cover.subtitle.trim().length / 48))
    : 0;
  const usedCoverTwips =
    (cover.paperTypeLabel.trim() ? 760 : 0) +
    (estTitleLines * 420 + 360) +
    (estSubLines > 0 ? estSubLines * 320 + 360 : 0) +
    (decodedCoverLogo ? Math.round((coverLogoH / 96) * 1440) + 600 : 480) +
    (cover.courseName.trim() ? 380 : 0) +
    (cover.lecturerName.trim() ? 600 : 0) +
    (validAuthors.length > 0 ? 580 + validAuthors.length * 400 : 0) +
    instLines.length * 360;

  const extraCoverTwips = Math.max(
    0,
    availableCoverHeightTwips - usedCoverTwips - 1100
  );
  const gapBeforeCenterTwips = Math.round(extraCoverTwips * 0.28);
  const gapAfterCenterTwips = Math.round(extraCoverTwips * 0.27);
  const gapBeforeInstTwips = Math.floor(extraCoverTwips * 0.45);

  if (cover.paperTypeLabel.trim()) {
    coverChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 80, after: 220, line: lineTwips },
        children: [
          new TextRun({
            text: cover.paperTypeLabel.trim().toUpperCase(),
            bold: true,
            font: FONT_FAMILY,
            size: sizeHalfPt + 4,
          }),
        ],
      })
    );
  }

  coverChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 220, line: lineTwips },
      children: [
        new TextRun({
          text: (cover.title || "JUDUL MAKALAH").toUpperCase(),
          bold: true,
          font: FONT_FAMILY,
          size: sizeHalfPt + 4,
        }),
      ],
    })
  );

  if (cover.subtitle.trim()) {
    coverChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 320, line: 276 },
        children: makeInlineTextRuns(cover.subtitle.trim(), sizeHalfPt),
      })
    );
  }

  if (decodedCoverLogo) {
    coverChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: {
          before: 240 + gapBeforeCenterTwips,
          after: 320 + gapAfterCenterTwips,
        },
        children: [
          new ImageRun({
            type: decodedCoverLogo.type,
            data: decodedCoverLogo.bytes,
            transformation: { width: coverLogoW, height: coverLogoH },
          }),
        ],
      })
    );
  } else {
    coverChildren.push(
      new Paragraph({
        spacing: {
          before: 240 + gapBeforeCenterTwips,
          after: 240 + gapAfterCenterTwips,
        },
        children: [],
      })
    );
  }

  if (cover.lecturerName.trim() || cover.courseName.trim()) {
    if (cover.courseName.trim()) {
      coverChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 80, line: 276 },
          children: [
            new TextRun({
              text: `Mata Kuliah: ${cover.courseName.trim()}`,
              font: FONT_FAMILY,
              size: sizeHalfPt,
            }),
          ],
        })
      );
    }
    if (cover.lecturerName.trim()) {
      coverChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 280, line: 276 },
          children: [
            new TextRun({
              text: `Dosen Pengampu: ${cover.lecturerName.trim()}`,
              font: FONT_FAMILY,
              size: sizeHalfPt,
            }),
          ],
        })
      );
    }
  }

  if (validAuthors.length > 0) {
    coverChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 100, after: 140 },
        children: [
          new TextRun({
            text: "Disusun Oleh:",
            bold: true,
            font: FONT_FAMILY,
            size: sizeHalfPt,
          }),
        ],
      })
    );

    const authorRows = validAuthors.map((a) => {
      const cleanAuthorName = parseInlineRuns(a.name.trim())
        .map((r) => r.text)
        .join("")
        .trim();
      return new TableRow({
        children: [
          new TableCell({
            borders: noBorders(),
            width: { size: 58, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { after: 60 },
                children: [
                  new TextRun({
                    text: cleanAuthorName || "-",
                    font: FONT_FAMILY,
                    size: sizeHalfPt,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            borders: noBorders(),
            width: { size: 42, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { after: 60 },
                children: [
                  new TextRun({
                    text: a.nim.trim() ? `(${a.nim.trim()})` : "",
                    font: FONT_FAMILY,
                    size: sizeHalfPt,
                  }),
                ],
              }),
            ],
          }),
        ],
      });
    });

    coverChildren.push(
      new Table({
        alignment: AlignmentType.CENTER,
        width: { size: 70, type: WidthType.PERCENTAGE },
        borders: noBorders(),
        rows: authorRows,
      })
    );
  }

  coverChildren.push(
    new Paragraph({
      spacing: { before: 480 + gapBeforeInstTwips, after: 80 },
      children: [],
    })
  );

  for (const instLine of instLines) {
    coverChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 60, line: 276 },
        children: [
          new TextRun({
            text: instLine.trim().toUpperCase(),
            bold: true,
            font: FONT_FAMILY,
            size: sizeHalfPt,
          }),
        ],
      })
    );
  }

  const sections: ISectionOptions[] = [
    {
      properties: {
        page: {
          size: pageSize,
          margin: pageMargin,
        },
      },
      headers: { default: emptyHeader },
      footers: { default: emptyFooter },
      children: coverChildren,
    },
  ];

  // --- SECTION 2: FRONT MATTER (Roman numerals i, ii, ...) ---
  const frontChildren: Array<Paragraph | Table | TableOfContents> = [];
  if (frontMatter.includeKataPengantar) {
    frontChildren.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { after: 280, line: lineTwips },
        children: [
          new TextRun({
            text: (
              frontMatter.kataPengantarTitle || "KATA PENGANTAR"
            ).toUpperCase(),
          }),
        ],
      })
    );

    frontChildren.push(
      ...renderContentBlocksToDocx(
        frontMatter.kataPengantarBlocks,
        doc,
        renderCtx
      )
    );

    if (
      frontMatter.signatureCityDate.trim() ||
      frontMatter.signatureLabel.trim()
    ) {
      frontChildren.push(
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { before: 360, after: 480 },
          children: [
            new TextRun({
              text: frontMatter.signatureCityDate.trim(),
              font: FONT_FAMILY,
              size: sizeHalfPt,
            }),
          ],
        })
      );
      frontChildren.push(
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { after: 120 },
          children: [
            new TextRun({
              text: frontMatter.signatureLabel.trim() || "Penulis",
              font: FONT_FAMILY,
              size: sizeHalfPt,
            }),
          ],
        })
      );
    }
  }

  if (frontMatter.includeDaftarIsi) {
    frontChildren.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        pageBreakBefore: frontMatter.includeKataPengantar,
        spacing: { after: 280, line: lineTwips },
        children: [new TextRun({ text: "DAFTAR ISI" })],
      })
    );

    frontChildren.push(
      new TableOfContents("Daftar Isi", {
        hyperlink: true,
        headingStyleRange: "1-3",
        tabLeader: LeaderType.DOT,
      })
    );
  }

  if (frontChildren.length > 0) {
    sections.push({
      properties: {
        type: SectionType.NEXT_PAGE,
        page: {
          size: pageSize,
          margin: pageMargin,
          pageNumbers: {
            start: 1,
            formatType: NumberFormat.LOWER_ROMAN,
          },
        },
      },
      headers: { default: emptyHeader },
      footers: {
        default: new Footer({
          children: [makePageNumberParagraph(AlignmentType.CENTER)],
        }),
      },
      children: frontChildren,
    });
  }

  // --- SECTION 3+: CHAPTERS & BIBLIOGRAPHY ---
  const buildChapterChildren = (
    chIndex: number,
    includePageBreakBeforeFirst: boolean
  ): Array<Paragraph | Table> => {
    const ch = chapters[chIndex];
    const items: Array<Paragraph | Table> = [];
    const babLabel = formatChapterLabel(chIndex, formatConfig.chapterNumberType);

    items.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        pageBreakBefore: includePageBreakBeforeFirst,
        spacing: { after: 280, line: lineTwips },
        children: [
          new TextRun({
            text: babLabel,
          }),
          new TextRun({
            text: ch.title.toUpperCase(),
            break: 1,
          }),
        ],
      })
    );

    items.push(...renderContentBlocksToDocx(ch.blocks, doc, renderCtx));

    ch.sections.forEach((sec, secIdx) => {
      const prefix = formatSubSectionPrefix(
        formatConfig.numberingStyle,
        chIndex,
        secIdx
      );
      items.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          alignment: AlignmentType.LEFT,
          spacing: { before: 200, after: 120, line: lineTwips },
          children: [
            new TextRun({
              text: `${prefix} ${sec.title}`,
            }),
          ],
        })
      );

      items.push(...renderContentBlocksToDocx(sec.blocks, doc, renderCtx));

      sec.children.forEach((subSec, subIdx) => {
        const subPrefix = formatSubSectionPrefix(
          formatConfig.numberingStyle,
          chIndex,
          secIdx,
          subIdx
        );
        items.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_3,
            alignment: AlignmentType.LEFT,
            spacing: { before: 140, after: 80, line: lineTwips },
            children: [
              new TextRun({
                text: `${subPrefix} ${subSec.title}`,
              }),
            ],
          })
        );
        items.push(...renderContentBlocksToDocx(subSec.blocks, doc, renderCtx));
      });
    });

    return items;
  };

  const buildBibliographyChildren = (
    pageBreakBefore: boolean
  ): Array<Paragraph | Table> => {
    const items: Array<Paragraph | Table> = [];
    items.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        pageBreakBefore,
        spacing: { after: 280, line: lineTwips },
        children: [
          new TextRun({
            text: (bibliography.title || "DAFTAR PUSTAKA").toUpperCase(),
          }),
        ],
      })
    );

    const entries = sortBibliographyItems(
      bibliography.items,
      bibliography.autoSortAlphabetical
    );

    const hangingTwips = cmToTwips(1.27);
    for (const entry of entries) {
      items.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { line: 240, after: 160 },
          indent: { left: hangingTwips, hanging: hangingTwips },
          children: makeInlineTextRuns(entry.text, sizeHalfPt),
        })
      );
    }

    return items;
  };

  if (formatConfig.pageNumberMode === "academic-standard") {
    chapters.forEach((_, chIdx) => {
      sections.push({
        properties: {
          type: SectionType.NEXT_PAGE,
          titlePage: true,
          page: {
            size: pageSize,
            margin: pageMargin,
            pageNumbers:
              chIdx === 0
                ? { start: 1, formatType: NumberFormat.DECIMAL }
                : { formatType: NumberFormat.DECIMAL },
          },
        },
        headers: {
          first: emptyHeader,
          default: new Header({
            children: [makePageNumberParagraph(AlignmentType.RIGHT)],
          }),
        },
        footers: {
          first: new Footer({
            children: [makePageNumberParagraph(AlignmentType.CENTER)],
          }),
          default: emptyFooter,
        },
        children: buildChapterChildren(chIdx, false),
      });
    });

    if (
      bibliography.includeDaftarPustaka &&
      bibliography.items.some((i) => i.text.trim())
    ) {
      sections.push({
        properties: {
          type: SectionType.NEXT_PAGE,
          titlePage: true,
          page: {
            size: pageSize,
            margin: pageMargin,
            pageNumbers:
              chapters.length === 0
                ? { start: 1, formatType: NumberFormat.DECIMAL }
                : { formatType: NumberFormat.DECIMAL },
          },
        },
        headers: {
          first: emptyHeader,
          default: new Header({
            children: [makePageNumberParagraph(AlignmentType.RIGHT)],
          }),
        },
        footers: {
          first: new Footer({
            children: [makePageNumberParagraph(AlignmentType.CENTER)],
          }),
          default: emptyFooter,
        },
        children: buildBibliographyChildren(false),
      });
    }
  } else {
    const bodyChildren: Array<Paragraph | Table> = [];
    chapters.forEach((_, chIdx) => {
      bodyChildren.push(...buildChapterChildren(chIdx, chIdx > 0));
    });
    if (
      bibliography.includeDaftarPustaka &&
      bibliography.items.some((i) => i.text.trim())
    ) {
      bodyChildren.push(...buildBibliographyChildren(chapters.length > 0));
    }

    if (bodyChildren.length > 0) {
      sections.push({
        properties: {
          type: SectionType.NEXT_PAGE,
          page: {
            size: pageSize,
            margin: pageMargin,
            pageNumbers: {
              start: 1,
              formatType: NumberFormat.DECIMAL,
            },
          },
        },
        headers: { default: emptyHeader },
        footers: {
          default: new Footer({
            children: [makePageNumberParagraph(AlignmentType.CENTER)],
          }),
        },
        children: bodyChildren,
      });
    }
  }

  return new Document({
    features: {
      updateFields: true,
    },
    numbering: {
      config: [
        {
          reference: "makalah-ordered",
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: "%1.",
              alignment: AlignmentType.START,
              style: {
                paragraph: {
                  indent: { left: cmToTwips(1.0), hanging: cmToTwips(0.6) },
                },
                run: { font: FONT_FAMILY, size: sizeHalfPt },
              },
            },
            {
              level: 1,
              format: LevelFormat.LOWER_LETTER,
              text: "%2.",
              alignment: AlignmentType.START,
              style: {
                paragraph: {
                  indent: { left: cmToTwips(1.75), hanging: cmToTwips(0.6) },
                },
                run: { font: FONT_FAMILY, size: sizeHalfPt },
              },
            },
            {
              level: 2,
              format: LevelFormat.LOWER_ROMAN,
              text: "%3.",
              alignment: AlignmentType.START,
              style: {
                paragraph: {
                  indent: { left: cmToTwips(2.5), hanging: cmToTwips(0.6) },
                },
                run: { font: FONT_FAMILY, size: sizeHalfPt },
              },
            },
          ],
        },
        {
          reference: "makalah-bullet",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "•",
              alignment: AlignmentType.START,
              style: {
                paragraph: {
                  indent: { left: cmToTwips(1.0), hanging: cmToTwips(0.6) },
                },
                run: { font: FONT_FAMILY, size: sizeHalfPt },
              },
            },
            {
              level: 1,
              format: LevelFormat.BULLET,
              text: "◦",
              alignment: AlignmentType.START,
              style: {
                paragraph: {
                  indent: { left: cmToTwips(1.75), hanging: cmToTwips(0.6) },
                },
                run: { font: FONT_FAMILY, size: sizeHalfPt },
              },
            },
            {
              level: 2,
              format: LevelFormat.BULLET,
              text: "▪",
              alignment: AlignmentType.START,
              style: {
                paragraph: {
                  indent: { left: cmToTwips(2.5), hanging: cmToTwips(0.6) },
                },
                run: { font: FONT_FAMILY, size: sizeHalfPt },
              },
            },
          ],
        },
      ],
    },
    styles: {
      default: {
        document: {
          run: {
            font: FONT_FAMILY,
            size: sizeHalfPt,
            color: "000000",
          },
        },
      },
      paragraphStyles: [
        {
          id: "Heading1",
          name: "Heading 1",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          paragraph: {
            outlineLevel: 0,
          },
          run: {
            font: FONT_FAMILY,
            size: sizeHalfPt + 2,
            bold: true,
            color: "000000",
          },
        },
        {
          id: "Heading2",
          name: "Heading 2",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          paragraph: {
            outlineLevel: 1,
          },
          run: {
            font: FONT_FAMILY,
            size: sizeHalfPt,
            bold: true,
            color: "000000",
          },
        },
        {
          id: "Heading3",
          name: "Heading 3",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          paragraph: {
            outlineLevel: 2,
          },
          run: {
            font: FONT_FAMILY,
            size: sizeHalfPt,
            bold: true,
            color: "000000",
          },
        },
        {
          id: "TOC1",
          name: "toc 1",
          basedOn: "Normal",
          next: "Normal",
          paragraph: makeTocParagraphStyle({
            alignment: AlignmentType.LEFT,
            spacing: { before: 60, after: 60, line: 276 },
            tabStops: tocTabStops,
          }),
          run: {
            font: FONT_FAMILY,
            size: sizeHalfPt,
            bold: true,
            color: "000000",
          },
        },
        {
          id: "TOC2",
          name: "toc 2",
          basedOn: "Normal",
          next: "Normal",
          paragraph: makeTocParagraphStyle({
            alignment: AlignmentType.LEFT,
            indent: { left: cmToTwips(0.6) },
            spacing: { before: 20, after: 40, line: 276 },
            tabStops: tocTabStops,
          }),
          run: {
            font: FONT_FAMILY,
            size: sizeHalfPt,
            bold: false,
            color: "000000",
          },
        },
        {
          id: "TOC3",
          name: "toc 3",
          basedOn: "Normal",
          next: "Normal",
          paragraph: makeTocParagraphStyle({
            alignment: AlignmentType.LEFT,
            indent: { left: cmToTwips(1.2) },
            spacing: { before: 20, after: 40, line: 276 },
            tabStops: tocTabStops,
          }),
          run: {
            font: FONT_FAMILY,
            size: sizeHalfPt,
            bold: false,
            color: "000000",
          },
        },
      ],
    },
    sections,
  });
}

export async function generateDocxBlob(doc: PaperDocument): Promise<Blob> {
  const wordDoc = buildDocxDocument(doc);
  return Packer.toBlob(wordDoc);
}

export async function generateDocxUint8Array(
  doc: PaperDocument
): Promise<Uint8Array> {
  const wordDoc = buildDocxDocument(doc);
  const buf = await Packer.toBuffer(wordDoc);
  return new Uint8Array(buf);
}

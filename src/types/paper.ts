export type NumberingStyle = "alpha-numeric" | "decimal";

export type PageNumberMode = "academic-standard" | "bottom-center";

export type ChapterNumberType = "roman" | "arabic";

export type PresetId = "standar-4433" | "skripsi-4333" | "seragam-3333" | "custom";

export interface AuthorInfo {
  id: string;
  name: string;
  nim: string;
}

export interface CoverInfo {
  paperTypeLabel: string;
  title: string;
  subtitle: string;
  courseName: string;
  lecturerName: string;
  authors: AuthorInfo[];
  programStudy: string;
  faculty: string;
  university: string;
  city: string;
  year: string;
  logoDataUrl: string | null;
  logoSizeCm?: number;
}

export interface FormatConfig {
  presetId: PresetId;
  marginsCm: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  };
  fontSizePt: number;
  lineSpacing: 1.15 | 1.5 | 2.0;
  firstLineIndentCm: number;
  numberingStyle: NumberingStyle;
  pageNumberMode: PageNumberMode;
  chapterNumberType: ChapterNumberType;
}

export interface ParagraphBlock {
  id: string;
  type: "paragraph";
  text: string;
  align?: "justify" | "left" | "center";
  indent?: boolean;
}

export interface ListBlock {
  id: string;
  type: "list";
  ordered: boolean;
  items: string[];
  /** Indent level per item: 0 (main), 1 (sub-point), 2 (sub-sub-point) */
  levels?: number[];
}

export interface TableBlock {
  id: string;
  type: "table";
  headers: string[];
  rows: string[][];
  hasHeader?: boolean;
  caption?: string;
}

export interface ImageBlock {
  id: string;
  type: "image";
  dataUrl: string;
  caption?: string;
  widthCm?: number;
}

export type ContentBlock = ParagraphBlock | ListBlock | TableBlock | ImageBlock;

export interface SubSectionNode {
  id: string;
  title: string;
  blocks: ContentBlock[];
  children: SubSectionNode[];
}

export interface ChapterNode {
  id: string;
  title: string;
  blocks: ContentBlock[];
  sections: SubSectionNode[];
}

export interface FrontMatterInfo {
  includeKataPengantar: boolean;
  kataPengantarTitle: string;
  kataPengantarBlocks: ContentBlock[];
  signatureCityDate: string;
  signatureLabel: string;
  includeDaftarIsi: boolean;
}

export interface BibliographyItem {
  id: string;
  text: string;
}

export interface BibliographyInfo {
  includeDaftarPustaka: boolean;
  title: string;
  autoSortAlphabetical: boolean;
  items: BibliographyItem[];
}

export interface PaperDocument {
  cover: CoverInfo;
  formatConfig: FormatConfig;
  frontMatter: FrontMatterInfo;
  chapters: ChapterNode[];
  bibliography: BibliographyInfo;
}

export interface InlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

export interface ParseReport {
  detectedCoverFields: string[];
  hasKataPengantar: boolean;
  chapterCount: number;
  subSectionCount: number;
  bibliographyCount: number;
  warnings: string[];
}

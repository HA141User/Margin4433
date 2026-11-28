import { DEFAULT_FORMAT_CONFIG, createId } from "@/lib/presets";
import { ContentBlock, PaperDocument, SubSectionNode } from "@/types/paper";

/**
 * Clean empty academic paper skeleton used as the default initial state
 * so students can start writing immediately without deleting dummy text.
 */
export function createBlankPaper(): PaperDocument {
  return {
    cover: {
      paperTypeLabel: "MAKALAH",
      title: "",
      subtitle: "",
      courseName: "",
      lecturerName: "",
      authors: [{ id: createId("author"), name: "", nim: "" }],
      programStudy: "",
      faculty: "",
      university: "",
      city: "",
      year: new Date().getFullYear().toString(),
      logoDataUrl: null,
      logoSizeCm: 5,
    },
    formatConfig: { ...DEFAULT_FORMAT_CONFIG },
    frontMatter: {
      includeKataPengantar: true,
      kataPengantarTitle: "KATA PENGANTAR",
      kataPengantarBlocks: [
        {
          id: createId("p"),
          type: "paragraph",
          text: "",
          indent: true,
        },
      ],
      signatureCityDate: "",
      signatureLabel: "Penulis",
      includeDaftarIsi: true,
    },
    chapters: [
      {
        id: createId("ch"),
        title: "PENDAHULUAN",
        blocks: [],
        sections: [
          {
            id: createId("sec"),
            title: "Latar Belakang",
            blocks: [
              { id: createId("p"), type: "paragraph", text: "", indent: true },
            ],
            children: [],
          },
          {
            id: createId("sec"),
            title: "Rumusan Masalah",
            blocks: [
              {
                id: createId("list"),
                type: "list",
                ordered: true,
                items: [""],
                levels: [0],
              },
            ],
            children: [],
          },
          {
            id: createId("sec"),
            title: "Tujuan Penulisan",
            blocks: [
              {
                id: createId("list"),
                type: "list",
                ordered: true,
                items: [""],
                levels: [0],
              },
            ],
            children: [],
          },
        ],
      },
      {
        id: createId("ch"),
        title: "PEMBAHASAN",
        blocks: [],
        sections: [
          {
            id: createId("sec"),
            title: "Landasan Teori",
            blocks: [
              { id: createId("p"), type: "paragraph", text: "", indent: true },
            ],
            children: [],
          },
          {
            id: createId("sec"),
            title: "Pembahasan Materi",
            blocks: [
              { id: createId("p"), type: "paragraph", text: "", indent: true },
            ],
            children: [],
          },
        ],
      },
      {
        id: createId("ch"),
        title: "PENUTUP",
        blocks: [],
        sections: [
          {
            id: createId("sec"),
            title: "Kesimpulan",
            blocks: [
              { id: createId("p"), type: "paragraph", text: "", indent: true },
            ],
            children: [],
          },
          {
            id: createId("sec"),
            title: "Saran",
            blocks: [
              { id: createId("p"), type: "paragraph", text: "", indent: true },
            ],
            children: [],
          },
        ],
      },
    ],
    bibliography: {
      includeDaftarPustaka: true,
      title: "DAFTAR PUSTAKA",
      autoSortAlphabetical: true,
      items: [{ id: createId("bib"), text: "" }],
    },
  };
}

/**
 * Complete filled sample academic paper for 1-click demo and automated testing.
 */
export function createSamplePaper(): PaperDocument {
  return {
    cover: {
      paperTypeLabel: "MAKALAH",
      title:
        "PENERAPAN TEKNOLOGI KECERDASAN BUATAN DALAM MENINGKATKAN EFEKTIVITAS PEMBELAJARAN DI PERGURUAN TINGGI",
      subtitle:
        "Disusun untuk Memenuhi Tugas Mata Kuliah Pengantar Teknologi Informasi",
      courseName: "Pengantar Teknologi Informasi",
      lecturerName: "Dr. Budi Santoso, S.Kom., M.Kom.",
      authors: [
        { id: createId("author"), name: "Andi Pratama", nim: "230101001" },
        { id: createId("author"), name: "Siti Rahmawati", nim: "230101014" },
      ],
      programStudy: "PROGRAM STUDI TEKNIK INFORMATIKA",
      faculty: "FAKULTAS ILMU KOMPUTER",
      university: "UNIVERSITAS NUSANTARA INDONESIA",
      city: "JAKARTA",
      year: "2026",
      logoDataUrl: null,
      logoSizeCm: 5,
    },
    formatConfig: { ...DEFAULT_FORMAT_CONFIG },
    frontMatter: {
      includeKataPengantar: true,
      kataPengantarTitle: "KATA PENGANTAR",
      kataPengantarBlocks: [
        {
          id: createId("p"),
          type: "paragraph",
          text: 'Puji syukur kehadirat Tuhan Yang Maha Esa atas segala rahmat dan karunia-Nya sehingga penulis dapat menyelesaikan makalah yang berjudul "Penerapan Teknologi Kecerdasan Buatan dalam Meningkatkan Efektivitas Pembelajaran di Perguruan Tinggi" tepat pada waktunya.',
          indent: true,
        },
        {
          id: createId("p"),
          type: "paragraph",
          text: "Makalah ini disusun untuk memenuhi salah satu tugas pada mata kuliah Pengantar Teknologi Informasi. Penulis mengucapkan terima kasih kepada Bapak Dr. Budi Santoso, S.Kom., M.Kom. selaku dosen pengampu serta seluruh pihak yang telah membantu dalam penyusunan makalah ini.",
          indent: true,
        },
        {
          id: createId("p"),
          type: "paragraph",
          text: "Penulis menyadari bahwa makalah ini masih jauh dari sempurna. Oleh karena itu, kritik dan saran yang membangun sangat penulis harapkan demi kesempurnaan karya tulis di masa mendatang.",
          indent: true,
        },
      ],
      signatureCityDate: "Jakarta, November 2026",
      signatureLabel: "Penulis",
      includeDaftarIsi: true,
    },
    chapters: [
      {
        id: createId("ch"),
        title: "PENDAHULUAN",
        blocks: [],
        sections: [
          {
            id: createId("sec"),
            title: "Latar Belakang",
            blocks: [
              {
                id: createId("p"),
                type: "paragraph",
                text: "Perkembangan teknologi informasi di era transformasi digital telah membawa perubahan signifikan dalam berbagai sektor kehidupan, termasuk sektor pendidikan tinggi. Perguruan tinggi dituntut untuk mampu beradaptasi dengan metode pembelajaran yang lebih adaptif, kolaboratif, dan berbasis data.",
                indent: true,
              },
              {
                id: createId("p"),
                type: "paragraph",
                text: "Salah satu inovasi yang berkembang pesat adalah pemanfaatan *Artificial Intelligence* (AI) sebagai sarana pendukung pembelajaran. Apabila dimanfaatkan secara etis dan terarah, teknologi ini dapat membantu personalisasi materi ajar serta mempercepat umpan balik akademik bagi mahasiswa.",
                indent: true,
              },
            ],
            children: [],
          },
          {
            id: createId("sec"),
            title: "Rumusan Masalah",
            blocks: [
              {
                id: createId("p"),
                type: "paragraph",
                text: "Berdasarkan latar belakang di atas, rumusan masalah dalam makalah ini adalah sebagai berikut:",
                indent: true,
              },
              {
                id: createId("list"),
                type: "list",
                ordered: true,
                items: [
                  "Apa konsep dasar penerapan kecerdasan buatan dalam pendidikan tinggi?",
                  "Bagaimana dampak pemanfaatan kecerdasan buatan terhadap efektivitas belajar mahasiswa?",
                  "Apa saja tantangan etika akademik yang perlu diperhatikan dalam penggunaannya?",
                ],
                levels: [0, 0, 0],
              },
            ],
            children: [],
          },
          {
            id: createId("sec"),
            title: "Tujuan Penulisan",
            blocks: [
              {
                id: createId("list"),
                type: "list",
                ordered: true,
                items: [
                  "Menjelaskan konsep penerapan kecerdasan buatan di lingkungan perguruan tinggi.",
                  "Menganalisis manfaat dan efektivitas pembelajaran berbantuan teknologi cerdas.",
                  "Merumuskan prinsip integritas akademik dalam pemanfaatan teknologi modern.",
                ],
                levels: [0, 0, 0],
              },
            ],
            children: [],
          },
        ],
      },
      {
        id: createId("ch"),
        title: "PEMBAHASAN",
        blocks: [],
        sections: [
          {
            id: createId("sec"),
            title: "Konsep Kecerdasan Buatan dalam Pendidikan",
            blocks: [
              {
                id: createId("p"),
                type: "paragraph",
                text: "Kecerdasan buatan dalam konteks pendidikan (*Artificial Intelligence in Education*) merujuk pada penggunaan sistem komputasi untuk mendukung proses instruksional, evaluasi, serta pengelolaan administrasi akademik secara efisien.",
                indent: true,
              },
            ],
            children: [],
          },
          {
            id: createId("sec"),
            title: "Dampak terhadap Efektivitas Pembelajaran",
            blocks: [
              {
                id: createId("p"),
                type: "paragraph",
                text: "Sistem pembelajaran adaptif memungkinkan mahasiswa mempelajari materi sesuai kecepatan pemahaman masing-masing. Selain itu, dosen dapat memetakan topik yang paling sulit dipahami kelas melalui analitik pembelajaran.",
                indent: true,
              },
            ],
            children: [],
          },
          {
            id: createId("sec"),
            title: "Etika dan Integritas Akademik",
            blocks: [
              {
                id: createId("p"),
                type: "paragraph",
                text: "Penggunaan teknologi di lingkungan kampus wajib berlandaskan kejujuran ilmiah. Mahasiswa tetap harus melakukan verifikasi sumber referensi primer, menyusun argumen kritis secara mandiri, dan mencantumkan sitasi sesuai kaidah penulisan ilmiah.",
                indent: true,
              },
            ],
            children: [],
          },
        ],
      },
      {
        id: createId("ch"),
        title: "PENUTUP",
        blocks: [],
        sections: [
          {
            id: createId("sec"),
            title: "Kesimpulan",
            blocks: [
              {
                id: createId("p"),
                type: "paragraph",
                text: "Penerapan teknologi kecerdasan buatan di perguruan tinggi mampu meningkatkan efektivitas pembelajaran melalui personalisasi materi dan efisiensi evaluasi akademik, selama diimbangi dengan literasi digital serta pedoman etika akademik yang jelas.",
                indent: true,
              },
            ],
            children: [],
          },
          {
            id: createId("sec"),
            title: "Saran",
            blocks: [
              {
                id: createId("p"),
                type: "paragraph",
                text: "Perguruan tinggi disarankan menyusun panduan resmi pemanfaatan teknologi pendukung akademik serta menyelenggarakan pelatihan literasi informasi bagi dosen dan mahasiswa.",
                indent: true,
              },
            ],
            children: [],
          },
        ],
      },
    ],
    bibliography: {
      includeDaftarPustaka: true,
      title: "DAFTAR PUSTAKA",
      autoSortAlphabetical: true,
      items: [
        {
          id: createId("bib"),
          text: "Holmes, W., Bialik, M., & Fadel, C. (2019). *Artificial Intelligence in Education: Promises and Implications for Teaching and Learning*. Center for Curriculum Redesign.",
        },
        {
          id: createId("bib"),
          text: "Nugroho, R. A., & Pratama, D. (2024). Transformasi Digital Pendidikan Tinggi di Indonesia. *Jurnal Teknologi Pendidikan Nusantara*, 12(2), 45-58.",
        },
        {
          id: createId("bib"),
          text: "Russell, S., & Norvig, P. (2021). *Artificial Intelligence: A Modern Approach* (4th ed.). Pearson Education.",
        },
      ],
    },
  };
}

export const createDefaultPaper = createSamplePaper;

export function hasNonEmptyBlocks(blocks: ContentBlock[]): boolean {
  for (const b of blocks) {
    if (b.type === "paragraph" && b.text.trim().length > 0) return true;
    if (b.type === "list" && b.items.some((i) => i.trim().length > 0)) {
      return true;
    }
    if (b.type === "table") return true;
    if (b.type === "image" && Boolean(b.dataUrl)) return true;
  }
  return false;
}

export function hasNonEmptySubSection(sec: SubSectionNode): boolean {
  if (hasNonEmptyBlocks(sec.blocks)) return true;
  return sec.children.some(hasNonEmptySubSection);
}

/**
 * Recursively checks every section of the document so user content in Kata Pengantar,
 * tables, images, lists, nested subsections, cover metadata, or bibliography is never lost silently.
 */
export function isPaperSubstantiallyEmpty(paper: PaperDocument): boolean {
  const { cover, frontMatter, chapters, bibliography } = paper;

  if (
    cover.title.trim() ||
    cover.subtitle.trim() ||
    cover.courseName.trim() ||
    cover.lecturerName.trim() ||
    cover.programStudy.trim() ||
    cover.faculty.trim() ||
    cover.university.trim() ||
    cover.city.trim() ||
    Boolean(cover.logoDataUrl)
  ) {
    return false;
  }

  if (cover.authors.some((a) => a.name.trim() || a.nim.trim())) {
    return false;
  }

  if (
    hasNonEmptyBlocks(frontMatter.kataPengantarBlocks) ||
    frontMatter.signatureCityDate.trim()
  ) {
    return false;
  }

  for (const ch of chapters) {
    if (hasNonEmptyBlocks(ch.blocks)) return false;
    if (ch.sections.some(hasNonEmptySubSection)) return false;
  }

  if (bibliography.items.some((item) => item.text.trim().length > 0)) {
    return false;
  }

  return true;
}

/**
 * Safely validates and merges persisted localStorage JSON onto a valid PaperDocument structure
 * so partial or outdated drafts never crash rendering.
 */
export function sanitizeLoadedPaper(raw: unknown): PaperDocument | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Partial<PaperDocument>;
  if (!candidate.cover || !Array.isArray(candidate.chapters)) return null;

  const fallback = createBlankPaper();
  return {
    cover: {
      ...fallback.cover,
      ...candidate.cover,
      authors:
        Array.isArray(candidate.cover.authors) &&
        candidate.cover.authors.length > 0
          ? candidate.cover.authors
          : fallback.cover.authors,
    },
    formatConfig: {
      ...fallback.formatConfig,
      ...(candidate.formatConfig || {}),
      marginsCm: {
        ...fallback.formatConfig.marginsCm,
        ...(candidate.formatConfig?.marginsCm || {}),
      },
    },
    frontMatter: {
      ...fallback.frontMatter,
      ...(candidate.frontMatter || {}),
      kataPengantarBlocks: Array.isArray(
        candidate.frontMatter?.kataPengantarBlocks
      )
        ? candidate.frontMatter.kataPengantarBlocks
        : fallback.frontMatter.kataPengantarBlocks,
    },
    chapters:
      candidate.chapters.length > 0 ? candidate.chapters : fallback.chapters,
    bibliography: {
      ...fallback.bibliography,
      ...(candidate.bibliography || {}),
      items: Array.isArray(candidate.bibliography?.items)
        ? candidate.bibliography.items
        : fallback.bibliography.items,
    },
  };
}

export const SAMPLE_MESSY_RAW_TEXT = `MAKALAH
DAMPAK MEDIA SOSIAL TERHADAP POLA KOMUNIKASI MAHASISWA
Mata Kuliah: Sosiologi Komunikasi
Dosen Pengampu: Dra. Ratna Sari, M.Si.
Disusun Oleh:
Rizky Ramadhan (220405019)
Nadia Putri (220405027)
Program Studi Ilmu Komunikasi
Fakultas Ilmu Sosial dan Ilmu Politik
Universitas Merdeka Jaya
Bandung
2026

Kata Pengantar
Puji syukur kami panjatkan ke hadirat Tuhan Yang Maha Esa karena berkat rahmat-Nya makalah tentang Dampak Media Sosial terhadap Pola Komunikasi Mahasiswa ini dapat diselesaikan dengan baik.
Kami mengucapkan terima kasih kepada Ibu Dra. Ratna Sari, M.Si. serta teman-teman yang telah berdiskusi dalam penyusunan tugas ini. Semoga makalah ini bermanfaat bagi pembaca.

BAB 1 PENDAHULUAN
1.1 Latar Belakang
Media sosial kini menjadi bagian tak terpisahkan dari keseharian mahasiswa. Interaksi yang dulunya dilakukan secara tatap muka di lingkungan kampus kini banyak berpindah ke ruang percakapan daring.
Perubahan ini memunculkan dinamika baru dalam cara mahasiswa berdiskusi, menyampaikan pendapat, maupun membangun jejaring akademik.
1.2 Rumusan Masalah
1. Bagaimana pola penggunaan media sosial di kalangan mahasiswa saat ini?
2. Apa dampak positif dan negatif media sosial terhadap komunikasi interpersonal mahasiswa?
1.3 Tujuan
1. Mendeskripsikan pola komunikasi mahasiswa melalui media sosial.
2. Mengidentifikasi dampak positif dan negatif penggunaan media sosial dalam interaksi perkuliahan.

Bab II
Pembahasan
A. Pola Komunikasi Digital Mahasiswa
Mahasiswa cenderung memanfaatkan grup pesan instan untuk koordinasi tugas kelompok serta platform mikroblog untuk berbagi informasi seputar akademik dan organisasi.
B. Dampak Positif dan Negatif
Secara positif, pertukaran informasi berlangsung sangat cepat melintasi batas ruang dan waktu. Namun di sisi lain, berkurangnya intensitas tatap muka dapat memicu kesalahpahaman konteks pesan nonverbal.

BAB III PENUTUP
A. Kesimpulan
Media sosial mempercepat arus komunikasi informasi akademik di kalangan mahasiswa, tetapi tetap memerlukan keseimbangan dengan komunikasi tatap muka agar kualitas empati dan kejelasan pesan terjaga.
B. Saran
Mahasiswa diharapkan bijak mengatur waktu penggunaan gawai serta mengutamakan etika berkomunikasi di ruang digital.

Daftar Pustaka
Nasrullah, R. (2017). Media Sosial: Perspektif Komunikasi, Budaya, dan Sosioteknologi. Bandung: Simbiosa Rekatama Media.
McQuail, D. (2020). McQuail's Mass Communication Theory (7th ed.). London: SAGE Publications.
Ardianto, E. (2019). Komunikasi Massa Suatu Pengantar. Bandung: Remaja Rosdakarya.`;

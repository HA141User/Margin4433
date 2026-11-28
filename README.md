# AutoMakalah

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-18181B)

**AutoMakalah** adalah aplikasi web *client-side* untuk menyusun struktur dan menyeragamkan format makalah akademik perguruan tinggi secara otomatis ke dalam dokumen **`.docx`** (Microsoft Word) dan **`.pdf`** siap kumpul — sepenuhnya berbasis aturan deterministik (*rule-based*), tanpa AI generatif.

![Tampilan Ruang Kerja AutoMakalah](./docs/workbench-preview.png)

---

## Latar Belakang

Mahasiswa kerap menghabiskan banyak waktu bukan pada substansi penulisan, melainkan pada pengaturan teknis tata letak dokumen: batas margin kertas `4-4-3-3` cm, spasi `1.5`, indentasi awal paragraf `1,27` cm, pemisahan halaman sampul tanpa nomor halaman, penomoran halaman Romawi (`i, ii`) pada Kata Pengantar & Daftar Isi, perubahan ke angka Arab (`1, 2, ...`) mulai BAB I, hingga penyusunan Daftar Isi dan *hanging indent* Daftar Pustaka.

**AutoMakalah** memisahkan urusan *konten* dari *tata letak*: penulis cukup mengimpor naskah mentah/file `.docx` yang sudah ada atau mengetik langsung di ruang kerja bersih, lalu sistem menghasilkan dokumen akhir sesuai kaidah penulisan ilmiah.

---

## Fitur Utama

- **Impor & Klasifikasi Bagian Deterministik (`.docx` & Teks Mentah)**
  Mengekstrak dan memetakan atribut Halaman Sampul (judul, mata kuliah, dosen pengampu, nama & NIM penyusun, prodi, fakultas, institusi, kota, tahun), Kata Pengantar, struktur `BAB I`–`BAB V` beserta sub-bab bertingkat, tabel, gambar, hingga Daftar Pustaka.
- **Precision Split-Workbench UI**
  Panel kiri berupa editor aliran naskah bebas distraksi (*auto-resizing paragraphs*, `Enter` untuk memecah paragraf baru, `Backspace` untuk menggabungkan paragraf) dan panel kanan berupa pratinjau cetak A4 yang otomatis menggulir mengikuti bagian yang sedang disunting.
- **Konfigurasi Tata Letak Fleksibel**
  - Preset standar margin kampus (`4-4-3-3`, `4-3-3-3`, `3-3-3-3`, atau ukuran kustom dalam `cm`).
  - Pergantian instan sistem penomoran sub-bab antara **Klasik (`A. → 1.`)** dan **Desimal (`1.1 → 1.1.1`)**.
  - Aturan posisi nomor halaman isi: **Standar Kampus** (kanan atas, namun halaman awal tiap BAB otomatis berpindah ke tengah bawah) atau **Tengah Bawah Semua Halaman**.
- **Ekspor Ganda Murni di Browser (Zero Server Binary)**
  - **Microsoft Word (`.docx`):** Dokumen OOXML *multi-section* asli dengan pengaturan `SectionBreak`, `titlePg` (*Different First Page*), `lowerRoman` & `decimal`, serta komponen `TableOfContents` resmi Word.
  - **Dokumen Cetak (`.pdf`):** Render PDF vektor A4 *2-pass* menggunakan `pdfmake` dan font open-source **Tinos** (*metric-compatible* dengan Times New Roman) sehingga nomor halaman pada Daftar Isi tercetak akurat.

---

## Arsitektur Sistem

```mermaid
flowchart LR
    A["Input: File .docx / Teks Mentah"] --> B["Rule-Based Classifier (mammoth + Regex)"]
    C["Input: Split-Workbench Editor"] --> D["PaperDocument AST"]
    B --> D
    D --> E["Synced A4 Print Preview"]
    D --> F["OOXML Exporter (.docx)"]
    D --> G["2-Pass Vector Exporter (.pdf)"]
```

Seluruh pemrosesan dokumen berlangsung di peramban (*browser*) pengguna — tidak ada isi makalah yang dikirim atau disimpan ke server eksternal, serta draf tersimpan otomatis di `localStorage`.

---

## Struktur Direktori

```text
automakalah/
├── docs/
│   └── workbench-preview.png       # Tangkapan layar antarmuka ruang kerja
├── public/
│   └── fonts/                      # Font Tinos (.ttf) berlisensi Apache 2.0 untuk mesin PDF
├── src/
│   ├── __tests__/
│   │   └── paperPipeline.test.ts   # Unit & round-trip test untuk parser, DOCX, dan PDF
│   ├── app/
│   │   ├── globals.css             # Konfigurasi tema Tailwind v4 & font kertas
│   │   ├── layout.tsx              # Root layout & pemuatan font aplikasi
│   │   └── page.tsx                # Shell utama aplikasi & menu ekspor
│   ├── components/
│   │   ├── BlockListEditor.tsx     # Editor aliran paragraf, daftar, tabel, dan gambar
│   │   ├── FormatSettingsBar.tsx   # Popover pengaturan margin, spasi, dan penomoran
│   │   ├── ImportModal.tsx         # Modal unggah .docx & pemetaan teks mentah
│   │   ├── PaperPreview.tsx        # Kanvas pratinjau kertas A4 tersinkronisasi
│   │   └── SectionEditor.tsx       # Aliran naskah per bagian & navigasi cepat
│   ├── lib/
│   │   ├── exporters/
│   │   │   ├── docxExporter.ts     # Generator OOXML multi-section (.docx)
│   │   │   └── pdfExporter.ts      # Generator PDF A4 2-pass (.pdf)
│   │   ├── parser/
│   │   │   ├── docxImporter.ts     # Ekstraktor HTML semantik dari file .docx
│   │   │   └── textClassifier.ts   # Mesin klasifikasi bagian makalah berbasis aturan
│   │   ├── presets.ts              # Konversi satuan (cm/twips/pt) & preset kampus
│   │   └── samplePaper.ts          # Draf awal & contoh naskah mentah untuk pengujian
│   └── types/
│       └── paper.ts                # Definisi tipe TypeScript untuk PaperDocument AST
├── .github/workflows/ci.yml        # Pipeline CI otomatis (Lint, Typecheck, Test, Build)
├── CONTRIBUTING.md                 # Panduan kontribusi pengembangan
└── LICENSE                         # Lisensi MIT
```

---

## Menjalankan secara Lokal

### Prasyarat
- **Node.js** versi `20.x` atau lebih baru
- **npm** versi `10.x` atau lebih baru

### Langkah Instalasi

```bash
# 1. Clone repositori
git clone https://github.com/<username-anda>/automakalah.git
cd automakalah

# 2. Pasang seluruh dependensi
npm install

# 3. Jalankan server pengembangan
npm run dev
```

Buka `http://localhost:3000` di browser.

### Perintah Pengujian & Kualitas Kode

```bash
npm test            # Menjalankan unit test dengan Vitest
npm run typecheck   # Memeriksa tipe statis TypeScript
npm run lint        # Memeriksa standar kode dengan ESLint
npm run build       # Membuat build produksi Next.js
```

---

## Deployment ke Vercel

Proyek ini dirancang agar kompatibel penuh dengan **Vercel** tanpa memerlukan konfigurasi *environment variable* maupun *serverless binary*:

1. Unggah (*push*) repositori ini ke akun GitHub Anda.
2. Buka [Vercel Dashboard](https://vercel.com/new) dan pilih **Import Git Repository**.
3. Pastikan *Framework Preset* terdeteksi sebagai **Next.js**, lalu klik **Deploy**.

---

## Kontribusi

Kontribusi berupa perbaikan *edge-case* parser naskah, penambahan preset pedoman kampus baru, maupun peningkatan aksesibilitas sangat terbuka. Silakan baca panduan lengkapnya di [CONTRIBUTING.md](./CONTRIBUTING.md).

---

## Lisensi

Didistribusikan di bawah [MIT License](./LICENSE). Berkas huruf **Tinos** di dalam `public/fonts/` didistribusikan di bawah [Apache License 2.0](./public/fonts/LICENSE-TINOS.txt).

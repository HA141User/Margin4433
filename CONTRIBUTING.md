# Panduan Kontribusi (Contributing Guide)

Terima kasih atas minat Anda untuk berkontribusi pada **AutoMakalah**. Dokumen ini menjelaskan alur kerja pengembangan dan standar pemeriksaan kode sebelum mengirimkan *Pull Request*.

## Alur Pengembangan

1. *Fork* repositori ini dan buat *branch* fitur atau perbaikan dari `main`:
   ```bash
   git checkout -b feat/nama-fitur
   ```
2. Pasang dependensi menggunakan `npm install`.
3. Lakukan perubahan kode secara terfokus dan tambahkan pengujian unit di `src/__tests__/` apabila menyentuh logika parser atau eksportir dokumen.

## Menambahkan Preset Pedoman Kampus Baru

Jika Anda ingin menambahkan preset margin atau aturan tata letak standar universitas tertentu:
1. Tambahkan definisi preset baru ke array `FORMAT_PRESETS` di `src/lib/presets.ts` beserta tipe ID-nya di `src/types/paper.ts`.
2. Pastikan nilai margin dinyatakan dalam satuan sentimeter (`cm`).

## Standar Pemeriksaan Sebelum Pull Request

Pastikan seluruh perintah berikut berjalan tanpa *error* sebelum membuat *Pull Request*:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Konvensi Pesan Commit

Gunakan awalan singkat yang jelas untuk pesan *commit*:
- `feat:` penambahan fitur baru
- `fix:` perbaikan *bug* pada parser, eksportir, atau antarmuka
- `refactor:` perapian struktur kode tanpa mengubah perilaku eksternal
- `test:` penambahan atau pembaruan pengujian unit
- `docs:` pembaruan dokumentasi

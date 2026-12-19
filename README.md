# fam3

Aplikasi silsilah keluarga yang bisa **disambungkan** dengan pohon keluarga lain.
Setiap keluarga memegang pohonnya sendiri. Dua pohon tersambung lewat **Kode Keluarga**
(`FAM-XXXX-XXX`) setelah kedua pemilik setuju, tanpa saling menimpa data.

Instruksi pengembangan dan aturan produk/UI: [`CLAUDE.md`](CLAUDE.md).
Prototipe interaktif: [`design/prototype.html`](design/prototype.html).

## Menjalankan di komputer sendiri

```bash
npm install
npm run dev          # http://localhost:3000
```

Tanpa variabel lingkungan apa pun, aplikasi memakai Postgres tertanam (PGlite) di `./.data`
dan menyiapkan dua keluarga contoh. Di halaman **Masuk**, pilih *Masuk sebagai Andi* atau
*Masuk sebagai Sari* untuk mencoba menyambung dua pohon. Hapus folder `.data` untuk mengulang data contoh
(hentikan `npm run dev` dulu).

## Deploy ke Vercel + Neon

1. Import repo ke Vercel. Di **Storage**, tambahkan **Neon** (region Singapura `aws-ap-southeast-1`).
   Ini mengisi `DATABASE_URL` dan `DATABASE_URL_UNPOOLED`.
2. Aktifkan **Neon Auth** di Neon Console, lalu isi `NEON_AUTH_BASE_URL` dan
   `NEON_AUTH_COOKIE_SECRET` (`openssl rand -base64 32`). Nyalakan Email OTP dan Google.
3. Tambahkan **Blob** di Vercel Storage untuk foto (`BLOB_READ_WRITE_TOKEN`) dan pilih akses **Private**.
   Foto tidak pernah punya alamat publik: browser membukanya lewat `/api/photo/<id>`, yang mengecek login dan
   filter privasi di setiap permintaan.
4. Isi `CRON_SECRET` (`openssl rand -base64 32`). Cron harian di `vercel.json` menghapus file foto orang yang
   sudah dihapus lebih dari 30 hari dan membersihkan penghitung batas spam.
5. Jalankan migrasi: `npm run db:migrate` (memakai `DATABASE_URL_UNPOOLED`).

Daftar lengkap variabel: [`.env.example`](.env.example).

## Perintah

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server pengembangan |
| `npm run lint` | Biome |
| `npm run typecheck` | TypeScript strict |
| `npm test` | Vitest: logika kekerabatan, privasi, Kode Keluarga, tata letak, pencocokan nama, penyambungan |
| `npm run test:e2e` | Playwright (mobile) + axe WCAG 2.2 AA. Pakai `PW_CHROMIUM_PATH` untuk Chromium yang sudah terpasang |
| `npm run db:generate` | Buat migrasi dari `src/lib/db/schema.ts` |
| `npm run db:migrate` | Terapkan migrasi ke Neon |

## Struktur

```
src/domain/      logika murni (tanpa I/O): graf keluarga, istilah kekerabatan, privasi,
                 Kode Keluarga, tata letak pohon, pencocokan nama ejaan lama
src/server/      baca/tulis database; setiap perubahan dicatat di change_log
src/lib/db/      skema Drizzle, koneksi Neon / PGlite, data contoh
src/lib/auth/    Neon Auth (atau login demo saat dev)
src/app/         halaman: /pohon /daftar /tambah /sambung /hubungan /mulai /masuk
src/components/  komponen UI (kartu pohon, wizard, dialog, toast Urungkan)
e2e/             uji alur utama + aksesibilitas
```

## Privasi

Semua data orang yang keluar dari server melewati satu filter (`src/domain/privacy.ts`):

- Anggota pohon sendiri melihat semuanya.
- Keluarga yang sudah tersambung melihat orang yang masih hidup hanya sebatas nama, foto, dan tahun lahir.
  Tempat, domisili, dan catatan tetap di dalam keluarga.
- Orang lain hanya melihat "Orang hidup" tanpa nama.
- "Masih hidup" berarti tidak ada tahun wafat dan lahir kurang dari 110 tahun lalu.

Sebelum disetujui (hanya memegang Kode Keluarga, atau permintaan masih menunggu):

- Orang hidup dari keluarga lain hanya muncul kalau **dua tanda** cocok: nama dan tahun lahir (selisih paling banyak
  2 tahun) yang sudah diketik peminta di pohonnya sendiri. Nama saja tidak cukup.
- Yang ditampilkan hanya nama, tanpa foto dan tanpa tahun lahir.
- Permintaan sambung hanya bisa ditujukan ke orang yang memang ditampilkan, atau orang yang sudah wafat.

Foto:

- Disimpan di Blob privat (atau di database saat pengembangan) dan hanya disajikan lewat `/api/photo/<id>`,
  yang menerapkan aturan di atas di setiap permintaan. Sambungan diputus atau orang dihapus berarti foto langsung
  berhenti tampil.
- File lama dihapus saat foto diganti; file milik orang yang dihapus dibuang setelah 30 hari (masa Urungkan).
- Salinan yang sudah pernah dilihat keluarga lain di perangkat mereka tidak bisa ditarik kembali. Ini juga
  ditulis di layar saat memilih foto.

## Rencana (belum dibuat)

Bagian ini jujur soal apa yang **belum** ada di kode, walaupun disebut di `CLAUDE.md`:

- Impor dan ekspor GEDCOM 7.0 / 5.5.1. Skema database sudah mengikuti model GEDCOM, tapi belum ada pengimpor
  maupun pengekspor.
- Terjemahan dengan next-intl (Inggris, Jepang). Semua teks UI masih ditulis langsung dalam bahasa Indonesia.
- Komponen shadcn/ui (Radix). UI saat ini memakai komponen dan CSS buatan sendiri.
- Layar riwayat dan rollback dari `change_log`. Semua perubahan (termasuk foto) sudah dicatat, tapi baru bisa
  dibatalkan lewat tombol Urungkan sesaat setelah menghapus atau menambah orang.
- Penggabungan dua catatan orang di satu pohon, beserta pembatalannya.

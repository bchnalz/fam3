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
3. Tambahkan **Blob** di Vercel Storage untuk foto (`BLOB_READ_WRITE_TOKEN`).
4. Jalankan migrasi: `npm run db:migrate` (memakai `DATABASE_URL_UNPOOLED`).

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

Semua data yang keluar dari server melewati satu filter (`src/domain/privacy.ts`):

- Anggota pohon sendiri melihat semuanya.
- Keluarga yang sudah tersambung melihat orang yang masih hidup hanya sebatas nama, foto, dan tahun lahir.
  Tempat, domisili, dan catatan tetap di dalam keluarga.
- Orang lain hanya melihat "Orang hidup" tanpa nama.
- "Masih hidup" berarti tidak ada tahun wafat dan lahir kurang dari 110 tahun lalu.

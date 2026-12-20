# fam3 — aplikasi family tree

Aplikasi silsilah keluarga yang bisa ditautkan dengan pohon keluarga orang lain.
Bahasa UI utama: Indonesia (lalu Inggris, Jepang).

## Stack
Target stack di bawah belum semuanya ada di kode (next-intl, shadcn/ui, GEDCOM, riwayat, penggabungan);
lihat bagian "Rencana" di README.
- Next.js 16 (App Router, Server Components, Server Actions), TypeScript strict
- Neon Postgres (region Singapura) + Drizzle ORM / drizzle-kit, Neon Auth
- Tailwind CSS v4 + shadcn/ui (Radix), Motion + React View Transitions
- Vercel (hosting, Blob untuk media), Zod, next-intl
- Vitest, Playwright, axe-core, Biome, GitHub Actions

## Aturan produk
- Arsitektur: pohon milik sendiri + tautan antar pohon yang disetujui kedua pemilik (bukan satu pohon global).
- Orang yang masih hidup (tanpa tanggal wafat, lahir < 110 tahun lalu) privat secara default.
  Semua data yang keluar dari server (halaman, API, pohon tertaut, ekspor GEDCOM) melewati satu filter privasi.
- Interop: impor/ekspor GEDCOM 7.0 dan 5.5.1.
- Setiap perubahan dicatat di change_log; penggabungan bisa dibatalkan.

## Aturan UI (usia 17 sampai 60+)
- Teks dasar 18px, bisa diperbesar sampai 24px; kontras WCAG 2.2 AA minimal.
- Target sentuh minimal 48x48px; ikon selalu berlabel; label form statis.
- Satu pertanyaan per layar di wizard; tombol Kembali terlihat; konfirmasi sebelum hapus; Urungkan tidak hilang sendiri.
- Animasi 150 sampai 400 ms, bermakna, hormati prefers-reduced-motion; setiap gestur punya alternatif tombol.

## Skill
Gunakan skill di `.claude/skills/`: impeccable (desain/audit visual), web-design-guidelines,
react-best-practices, composition-patterns, react-view-transitions, neon-postgres, neon-auth,
postgres-best-practices. Jalankan audit visual + aksesibilitas di akhir setiap fase.

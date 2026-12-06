# To-Do List Kelas — Fondasi

Aplikasi web lokal untuk satu kelas: siswa, guru wali, dan admin.

## Menjalankan

```bash
cd app
npm install
npm run seed
npm run dev
```

Buka `http://localhost:3000/register` untuk mendaftar siswa, atau `/health` untuk cek server.

Demo admin: `admin` / `admin123` (hanya untuk demo; ganti di production).

## Fitur fondasi

- Registrasi siswa: validasi NIS, email, kode kelas; duplikat NIS/email diblokir; password disimpan sebagai hash scrypt.
- Tampilan daftar siswa server-rendered di `/register`.

## Tes

```bash
npm test
```

## Struktur awal

- `src/server.js` — entry point HTTP.
- `src/app.js` — factory server dan route health.
- `src/db.js` — koneksi SQLite dan migration.
- `src/seed.js` — seed kelas dan admin demo.
- `migrations/` — SQL manual sederhana.
- `test/` — test `node:test`.

## Keputusan fondasi

- HTTP server: `node:http` bawaan.
- Database: `node:sqlite`, file `data/app.db`.
- Test runner: `node:test`.
- Sesi: tabel SQLite (implementasi auth fase berikutnya).
- UI: server-rendered + minimal JS.
- Migration: file SQL manual + status sederhana.

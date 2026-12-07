# To-Do List Kelas

Aplikasi web lokal untuk satu kelas: siswa, guru wali, dan admin.

## Menjalankan

```bash
cd app
npm install
npm run seed
npm run dev
```

Buka `http://localhost:3000/register` untuk mendaftar siswa, `/login` untuk siswa, atau `/health` untuk cek server.

Demo admin: `admin` / `admin123` (hanya untuk demo; ganti di production).

## Fitur fondasi

- Registrasi siswa: validasi NIS, email, kode kelas; duplikat NIS/email diblokir; password disimpan sebagai hash scrypt.
- Tampilan daftar siswa server-rendered di `/register`.
- Login siswa di `/login`, dashboard terproteksi `/dashboard`, logout via `POST /logout`.
- Login guru di `/login/guru` dengan NIP + password.
- Login admin terpisah di `/login/admin` dengan halaman admin terproteksi `/admin`.
- Edit profil di `/profile` untuk siswa, guru, dan admin.
- Tugas kelas-wide di `/tasks`: daftar/filter status dan mata pelajaran, buat tugas, ubah status sendiri (siswa), edit/hapus milik sendiri atau tugas kelas oleh guru, admin hanya membaca.
- Rekap guru di `/tasks/recap`: status kumpul/tidak per siswa, tanpa skor atau nilai.
- Catatan & forum di `/notes`: catatan pribadi siswa, bagikan ke forum, catatan guru otomatis dibagikan, dan komentar pada catatan.
- Komentar pada tugas di detail tugas `/tasks/:id`; terlihat forum dan memberi notifikasi ke pengunggah.
- Notifikasi in-app di `/notifications`: notifikasi unggahan tugas/catatan ke seluruh forum kelas dan komentar ke pengunggah, disertai email ke sink test/file `data/mail.log`.

## Pengingat email

Scheduler berjalan saat server hidup (setiap 60 detik, bisa diatur `REMINDER_INTERVAL_MS`).

- Normal: pengingat harian pukul 09:00 WIB sampai H-1; H-1 1x; H+1 3x pada +1 jam, +6 jam, dan +12 jam.
- Tugas dibuat <24 jam sebelum tenggat tetap mendapat catch-up.
- Tugas yang sudah selesai tidak dipengingat; pengiriman idempoten dan tercatat di tabel `reminders`.
- Mode presentasi: `REMINDER_PRESENTATION=1` mempersingkat jendela menjadi H-1 2 menit sebelum tenggat dan H+1 3x pada +1/+2/+3 menit.
- Email ditulis ke `data/mail.log` saat menjalankan server; test memakai memory sink.

## Rehearsal presentasi

Untuk latihan presentasi, jalankan server dengan data demo dan jendela pengingat yang dipersingkat:

```bash
cd app
npm run demo:presentation
```

Buka `http://localhost:3100`. Skrip memakai `data/presentation.db` dan menulis email test ke `data/presentation-mail.log`. Gunakan akun demo berikut:

- Siswa: NIS `12345/2025.001` / password `siswa123`
- Guru: NIP `1998000001` / password `guru123`
- Admin: `admin` / `admin123`

Data demo sudah berisi tugas `Tugas Presentasi` (tenggat sekitar 5 menit setelah skrip dimulai) dan catatan `Catatan Presentasi` yang dibagikan ke forum. Setiap kali skrip dijalankan, tugas demo diperbarui ke tenggat baru, jadi latihan bisa diulang. Untuk fresh state, hentikan server lalu hapus `data/presentation.db` dan `data/presentation-mail.log`.

Alur demo cepat: admin membuka `/admin` untuk melihat ringkasan dan batas baca-saja; guru membuat tugas dan membuka `/tasks/recap`; siswa login, memfilter tugas, mengubah status, membuat dan membagikan catatan, lalu berkomentar. Notifikasi muncul di `/notifications` dan emailnya masuk ke log. Mode presentasi menggeser jendela pengingat menjadi H-1 2 menit dan H+1 1/2/3 menit; jalankan `npm test` untuk memastikan mode normal tetap tidak terpengaruh.

Alur dan slide presentasi lengkap ada di `PRESENTATION.md`.

## Kelola admin

- `/admin` menampilkan ringkasan, semua akun, tugas, dan catatan forum kelas.
- `/admin/students`, `/admin/teachers`, dan `/admin/classes` untuk create/edit/nonaktifkan/hapus siswa, guru, dan kelas.
- Akun yang dinonaktifkan tidak bisa login; sesi lama dibersihkan. Penghapusan akun ditolak bila masih memiliki tugas, catatan, atau komentar.
- Admin dapat membaca tugas/catatan forum dan tidak dapat membuat/mengubah/menghapus unggahan forum.
- Migrasi `004_admin.sql` menambahkan status aktif pengguna.

Demo guru: NIP `1998000001` / `guru123` (hanya untuk demo; ganti di production).

## Tes

```bash
npm test
```

## Tampilan

- Tampilan responsif: top bar untuk desktop dan bottom navigasi untuk mobile.
- Parallax halus di latar, kartu glassmorphism, dan gerakan halamannya dibatasi oleh `prefers-reduced-motion`.
- Ilustrasi Lottie untuk kondisi kosong (tugas, catatan, notifikasi) memakai `lottie-web` lokal di `public/vendor`.
- Aset statis dilayani langsung oleh aplikasi: `/styles.css`, `/app.js`, `/lottie-init.js`, `/vendor/...`, dan `/animations/...`.

## Struktur awal

- `src/server.js` — entry point HTTP.
- `src/app.js` — factory server dan route health.
- `src/db.js` — koneksi SQLite dan migration.
- `src/seed.js` — seed kelas, admin demo, dan guru demo.
- `src/auth/` — sesi dan login.
- `src/profile.js` — validasi/update profil.
- `src/tasks.js` — validasi dan aturan aksi tugas.
- `src/notes.js` — validasi, visibilitas, dan CRUD catatan.
- `src/comments.js` — komentar pada tugas/catatan.
- `src/notifications.js` — notifikasi in-app, email sink, dan rekap notifikasi.
- `src/reminders.js` — jadwal pengingat, tick scheduler, dan mode presentasi.
- `src/admin.js` — validasi dan layanan kelola akun siswa/guru serta kelas.
- `src/pages/admin.js` — halaman dashboard dan manajemen admin.
- `src/pages/tasks.js` — daftar, form, detail, dan rekap tugas.
- `src/pages/notes.js` — daftar, form, detail, dan notifikasi.
- `src/pages/` — halaman auth, profil, tugas, catatan, dan notifikasi.
- `public/` — aset statis UI: `styles.css`, `app.js`, `lottie-init.js`, `vendor/lottie-web.min.js`, dan `animations/*.json`.
- `migrations/` — SQL manual sederhana.
- `test/` — test `node:test`.

## Keputusan fondasi

- HTTP server: `node:http` bawaan.
- Database: `node:sqlite`, file `data/app.db`.
- Test runner: `node:test`.
- Sesi: tabel SQLite, cookie `HttpOnly`/`SameSite=Lax`.
- Identitas guru: NIP disimpan di kolom `users.nis` karena schema memakai kolom itu sebagai identitas unik siswa/guru.
- UI: server-rendered + minimal JS.
- Migration: file SQL manual + status sederhana.

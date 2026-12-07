# Dokumentasi Aplikasi To-Do List Kelas

## 1. Aplikasi ini apa?

To-Do List Kelas adalah aplikasi web untuk satu kelas. Siswa dapat mengelola tugas dan
catatannya sendiri. Guru dapat memberi tugas dan melihat siapa yang sudah mengumpulkan.
Admin mengelola akun dan kelas, tetapi hanya boleh membaca isi kelas.

Aplikasi ini dibuat dengan Node.js dan database SQLite. Tidak memakai framework web,
jadi ringan dan langsung bisa dijalankan.

## 2. Cara menjalankan

1. Buka folder `app` di VS Code.
2. Ketik di terminal VS Code:

   ```
   npm install
   npm run seed
   npm run dev
   ```

   Cara paling mudah: double-click file **`MULAI-PRESENTASI.bat`**.
3. Buka `http://localhost:3000` — otomatis diarahkan ke halaman login.

Akun demo:

| Siapa | Masuk di | Username | Sandi |
|---|---|---|---|
| Admin | `/login/admin` | `admin` | `admin123` |
| Guru | `/login/guru` | `1998000001` (NIP) | `guru123` |
| Siswa | `/login` (daftar dulu di `/register`) | NIS, contoh `12345/1234.123` | bebas saat daftar |

Kode kelas untuk mendaftar siswa: **`XI PPLG 1`**

## 3. Tiga pengguna dan apa yang bisa dilakukan

| Pengguna | Bisa apa saja |
|---|---|
| **Siswa** | Melihat tugas kelas, mengubah status tugasnya sendiri, mengedit/menghapus tugas dan catatan miliknya sendiri, membagikan catatan ke forum kelas, memberi komentar, melihat notifikasi |
| **Guru wali** | Membuat tugas untuk kelasnya, mengedit/menghapus tugas siswa (tetapi **tidak** mengubah status milik siswa), melihat rekap pengumpulan, catatannya langsung tampil di forum |
| **Admin** | Membuat/mengedit/menonaktifkan akun siswa dan guru, mengelola kelas. Admin **hanya membaca** tugas dan forum — tidak bisa membuat atau mengubah unggahan siapa pun |

**Kenapa tampilannya berbeda-beda?**
Kodenya satu, tetapi menunya menyesuaikan peran. Di `src/html.js`, menu dipilih dari
peran pengguna: admin mendapat menu Ringkasan/Siswa/Guru/Kelas, guru mendapat menu
Buat Tugas dan Rekap, siswa mendapat menu Tugas/Catatan biasa. Halaman utama juga
berbeda: admin ke `/admin`, siswa dan guru ke `/dashboard` (dengan tombol berbeda).
Selain tampilan, aturan izinnya juga diperiksa di server (`src/tasks.js` dan
`src/notes.js`), jadi aksi yang dilarang tetap ditolak walau tombolnya tidak terlihat.

## 4. Kode yang menghubungkan pengguna

Siswa, guru, dan admin terhubung lewat kode bersama ini:

- **Satu tabel pengguna** — semua peran disimpan di tabel `users` dengan kolom `role`
  (`student`, `teacher`, `admin`) dan terikat ke kelas lewat `class_id`.
- **Login yang sama** — ketiga halaman login memakai fungsi yang sama:
  `loginWithIdentifier()` di `src/auth/login.js`. Sesi login juga sama
  (`src/auth/session.js`), dan setiap halaman membaca pengguna yang sedang login lewat
  `currentUser()` di `src/app.js`.
- **Admin membuat guru** — `createTeacher()` dan `updateTeacher()` di `src/admin.js`
  membuat akun guru sekaligus menetapkan kelasnya.
- **Berbagi kelas yang sama** — guru dan siswa sekelas melihat tugas dan forum yang sama.
  Catatan guru otomatis dibagikan; siswa bisa membagikan catatannya; admin bisa membaca
  dan berkomentar pada catatan yang dibagikan.
- **Notifikasi untuk semua** — `src/notifications.js` mengirim notifikasi dan email ke
  seluruh anggota kelas saat ada unggahan baru, dan memberi tahu pengunggah saat ada
  komentar baru.

## 5. Isi database

Database disimpan di satu file: `data/app.db` (SQLite). Isinya:

| Tabel | Isinya |
|---|---|
| `classes` | Kelas (saat ini: XI PPLG 1) |
| `users` | Akun siswa, guru, admin |
| `sessions` | Sesi login yang masih berlaku |
| `tasks` | Tugas-tugas kelas |
| `task_status` | Status tiap siswa untuk tiap tugas (belum / selesai) |
| `notes` | Catatan siswa dan guru |
| `comments` | Komentar pada tugas dan catatan |
| `notifications` | Notifikasi untuk tiap pengguna |
| `reminders` | Catatan pengingat yang sudah terkirim |

Hubungan antar-tabel digambarkan pada ERD di bagian 7.

## 6. Diagram DFD (alur data)

Cara membacanya: **kotak kuning** = orang/sistem di luar aplikasi, **lingkaran biru** =
proses di dalam aplikasi, **kotak hijau** = tempat data disimpan. Panah = aliran data.

**Level 0 — gambaran besar.** Aplikasi di tengah, empat pihak di sekelilingnya.

![DFD Level 0](diagram/dfd-level-0.png)

**Level 1 — empat proses utama.** 1.0 login & akun, 2.0 tugas & rekap,
3.0 catatan/forum/komentar, 4.0 notifikasi & pengingat.

![DFD Level 1](diagram/dfd-level-1.png)

**Level 2 — rincian proses tugas.** 3.1 buat tugas, 3.2 daftar & filter,
3.3 ubah status (khusus siswa), 3.4 edit/hapus, 3.5 rekap (khusus guru).

![DFD Level 2](diagram/dfd-level-2.png)

## 7. Diagram ERD (hubungan tabel)

**Level 0 — tabel utamanya saja.**

![ERD Level 0](diagram/erd-level-0.png)

**Level 1 — ditambah kolom kuncinya (PK = kunci utama, FK = penghubung ke tabel lain).**

![ERD Level 1](diagram/erd-level-1.png)

**Level 2 — semua kolom seperti di database asli.**

![ERD Level 2](diagram/erd-level-2.png)

## 8. Keamanan (singkatnya)

- Sandi disimpan sebagai hash scrypt dengan garam (salt) acak — tidak ada sandi asli yang disimpan.
- Login memakai cookie yang aman (`HttpOnly`, `SameSite=Lax`); sesi berlaku 7 hari.
- Semua kiriman data (POST) hanya diterima dari alamat aplikasi sendiri (anti-CSRF).
- Semua teks dari pengguna ditampilkan dengan aman sehingga tidak bisa menyisipkan script (anti-XSS).
- Hak akses diperiksa di server: siswa luar kelas tidak bisa membuka tugas kelas lain.

## 9. Pengujian

Perintahnya: `npm test` — **77 test, semuanya lulus**. Isinya: alur lengkap siswa, guru,
dan admin; aturan izin; password dan sesi; jadwal pengingat (dengan jam palsu);
notifikasi (dengan email palsu); dan tampilan (CSS/JS/animasi).

## 10. Yang belum ada (rencana lanjut)

- Email masih masuk ke file `data/mail.log`, belum SMTP sungguhan.
- Belum ada lampiran tugas, pencarian/pagination daftar, dan lupa sandi lewat email.
- Database SQLite cocok untuk satu kelas/lokal; untuk banyak pengguna bersamaan bisa
  pindah ke PostgreSQL nanti.

## File penting

| File | Gunanya |
|---|---|
| `src/server.js` | Titik mulai aplikasi |
| `src/app.js` | Semua alamat halaman (route) |
| `src/db.js` | Hubungan ke database SQLite |
| `src/html.js` | Kerangka halaman + menu per peran |
| `src/tasks.js` / `src/notes.js` | Aturan tugas dan catatan |
| `src/notifications.js` / `src/reminders.js` | Notifikasi dan pengingat |
| `src/admin.js` | Kelola akun dan kelas |
| `public/` | Tampilan: `styles.css`, `app.js`, animasi Lottie |
| `diagram/` | Gambar DFD dan ERD di atas |
| `MULAI-PRESENTASI.bat` | Menjalankan aplikasi dengan satu klik |

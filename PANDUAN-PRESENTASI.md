# Panduan Presentasi — To-Do List Kelas (versi sederhana)

> Cara pakai: ikuti urutan 1 → 2 → 3 di bawah. Setiap langkah ada tulisan
> **“Tunjukkan”** (yang dibuka/di-klik) dan **“Katakan”** (kalimat yang diucapkan).
> Tidak perlu menghafal kode — cukup tunjuk bagian yang disebut.

## Persiapan (sebelum maju / sebelum presentasi)

1. **Tunjukkan:** double-click file **`MULAI-PRESENTASI.bat`** di folder `app`.
   Browser otomatis terbuka di `http://localhost:3000/login`.
   > **Katakan:** “Aplikasi ini saya jalankan dengan satu file, database demo langsung disiapkan.”

2. Siapkan VS Code: buka folder `app` (atau file `todo-class.code-workspace`).
   > **Katakan:** “Ini kode sumbernya, saya akan tunjukkan bagian pentingnya.”

## Urutan presentasi (±5 menit)

### 1) Kode inti — cukup 3 file, tidak perlu dibaca semua
**Tunjukkan:** `src/server.js`, lalu `src/app.js`, lalu `src/db.js`.
> **Katakan:** “`server.js` adalah titik mulai aplikasi. Di `app.js` semua alamat halaman (route) diatur. Di `db.js` aplikasi terhubung ke database SQLite.”

### 2) Admin — “panitianya”
**Tunjukkan:** browser → `/login/admin` → login `admin` / `admin123` → halaman `/admin`.
> **Katakan:** “Admin mengelola akun siswa, guru, dan kelas. Admin bisa melihat semua isi forum, tetapi tidak bisa mengubah tugas atau catatan — hanya membaca.”

### 3) Guru — “pembuat tugas”
**Tunjukkan:** logout → `/login/guru` → NIP `1998000001` / `guru123` → buat tugas di `/tasks/new`, lalu buka `/tasks/recap`.
> **Katakan:** “Guru membuat tugas untuk satu kelas. Halaman rekap menunjukkan siswa mana yang sudah dan belum mengumpulkan — tanpa nilai, hanya status.”

### 4) Siswa — “pengguna utama”
**Tunjukkan:** logout → `/register` (NIS contoh `12345/1234.123`, email bebas, password bebas, kode kelas `XI PPLG 1`) → login → ubah status tugas → buat catatan di `/notes`, klik **Bagikan** → teman/guru bisa berkomentar.
> **Katakan:** “Siswa mendaftar dengan NIS dan kode kelas. Siswa hanya bisa mengubah tugas dan catatannya sendiri. Catatan pribadi bisa dibagikan ke forum kelas.”

### 5) Notifikasi + pengingat — “fitur unggulan”
**Tunjukkan:** `/notifications`.
> **Katakan:** “Setiap unggahan dan komentar membuat notifikasi di aplikasi dan email. Selain itu ada pengingat otomatis: H-1 satu kali, lalu H+1 tiga kali, selama tugas belum selesai.”

### 6) Penutup
**Tunjukkan:** kembali ke VS Code, folder `public/`.
> **Katakan:** “Tampilannya responsif untuk HP dan laptop, ada animasi halus, dan tetap ringan karena dibuat dengan JavaScript seperlunya. Terima kasih.”

## Akun demo (hafalkan ini saja)

| Peran | Alamat login | Username / NIS / NIP | Password |
|---|---|---|---|
| Siswa | `/login` (daftar dulu di `/register`) | bebas, contoh `12345/1234.123` | bebas (yang dibuat saat daftar) |
| Guru | `/login/guru` | `1998000001` | `guru123` |
| Admin | `/login/admin` | `admin` | `admin123` |

Kode kelas untuk daftar siswa: **`XI PPLG 1`**

## Kalau ada masalah saat presentasi

- **“EADDRINUSE :::3000” / Failed running:** artinya server sudah jalan dari sebelumnya. Tidak apa-apa — langsung buka `http://localhost:3000/login`, jangan jalankan lagi. Di terminal yang error tekan `Ctrl+C`.
- **Halaman kosong di `http://localhost:3000`:** sekarang otomatis diarahkan ke login. Jika masih kosong, buka langsung `http://localhost:3000/login`.
- **Lupa password demo:** guru `guru123`, admin `admin123`. Siswa bebas — buat akun baru saja di `/register`.
- **Test:** ketik `npm test` di terminal VS Code → 77 test harus lulus semua. Kalimatnya: “Aplikasi ini teruji otomatis.”
- Angka “Problems 32” di VS Code adalah Spell Checker (kata Bahasa Indonesia) — bukan error. Sudah dimatikan di `.vscode/settings.json`; bila masih muncul, abaikan saja.

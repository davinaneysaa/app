# Rangkuman Pertanyaan & Jawaban Penguji — To-Do List Kelas

> Cara pakai: baca jawaban “siap ucap” di bawah ini. Pertanyaan yang paling sering
> ditanyakan diberi tanda ⭐. Jawaban sengaja dibuat pendek dan sederhana —
> kalau ditanya lebih dalam, jawab sesuai poin “kalau ditanya lanjut”.

## Pembuka 30 detik (biasanya pertanyaan pertama penguji)

**“Jelaskan proyek Anda dalam waktu singkat.”**

> “Saya membuat aplikasi web To-Do List Kelas berbasis web lokal dengan database SQLite.
> Ada tiga peran: siswa mengelola tugas dan catatan pribadinya, guru membuat tugas
> dan melihat rekap pengumpulan, admin mengelola akun dan hanya membaca forum.
> Fiturnya: tugas per kelas dengan filter, catatan pribadi yang bisa dibagikan ke forum,
> komentar, notifikasi in-app dan email, serta pengingat otomatis H-1 dan H+1.
> Teknologi yang dipakai Node.js tanpa framework dan SQLite bawaan, diuji otomatis
> dengan 77 test.”

---

## A. Latar belakang & tujuan

### ⭐ “Masalah apa yang ingin diselesaikan aplikasi ini?”
> “Masalahnya pengumpulan tugas sering tercecer: tugas dari guru tidak terpantau siapa
> yang sudah dan belum mengumpulkan, catatan siswa tidak terorganisir, dan siswa sering
> lupa tenggat. Aplikasi ini menyatukan tugas, catatan/forum, dan pengingat dalam satu
> tempat per kelas.”

### “Siapa penggunanya?”
> “Tiga peran: siswa, guru wali, dan admin. Masing-masing punya halaman login terpisah
> dan hak akses berbeda.”

### “Mengapa hanya satu kelas?”
> “Itu ruang lingkup awal (MVP) agar fokus ke alur inti. Secara struktur database sudah
> siap banyak kelas karena setiap user dan tugas terikat ke `class_id` — tinggal ditambah
> antarmuka pengelolanya.”

## B. Teknologi & arsitektur

### ⭐ “Mengapa Node.js tanpa framework? Tidak pakai Express/Laravel/dll?”
> “Node.js versi 24 sudah punya `node:http` dan `node:sqlite` bawaan, jadi tidak perlu
> framework dan tidak ada proses build. Dependency runtime praktis nol (hanya `lottie-web`
> untuk animasi, dan itu pun file lokal). Tujuannya ringan, mudah dijalankan di laptop
> mana pun, dan saya memegang kontrol penuh atas routing dan keamanan.”

### ⭐ “Bagaimana arsitektur aplikasinya?”
> “Server-rendered dengan pola berlapis sederhana:
> `src/server.js` titik mulai (buka database, jalankan migration, nyalakan server dan
> scheduler), `src/app.js` factory server dan semua route, `src/db.js` koneksi SQLite,
> modul layanan di `src/tasks.js`, `src/notes.js`, `src/notifications.js`,
> `src/reminders.js`, `src/admin.js`, dan halaman di `src/pages/`.
> File statis UI (CSS/JS/Lottie) dilayani langsung dari folder `public/`.”

### “Mengapa server-rendered, bukan SPA seperti React?”
> “Kebutuhan aplikasi ini form dan daftar biasa, bukan aplikasi real-time berat.
> Server-rendered lebih sederhana: tanpa build step, tanpa API terpisah, dan halaman
> langsung tampil dari server. JavaScript di browser hanya untuk animasi parallax dan
> Lottie.”

### “Bagaimana cara menjalankan aplikasinya?”
> “Di folder `app`: `npm install`, `npm run seed`, `npm run dev`, lalu buka
> `http://localhost:3000`. Atau double-click `MULAI-PRESENTASI.bat`.
> Demo guru `1998000001/guru123`, admin `admin/admin123`, siswa daftar di `/register`
> dengan kode kelas `XI PPLG 1`.”

## C. Database

### ⭐ “Mengapa memakai SQLite dan bukan MySQL/PostgreSQL?”
> “SQLite adalah file database lokal, tidak perlu server terpisah — cocok untuk satu
> kelas dan demo di laptop. Node 24 juga sudah menyediakan `node:sqlite` bawaan,
> jadi tidak perlu install driver. Transaksinya tetap ACID. Kelemahannya di tulis
> bersamaan banyak pengguna (single-writer), karena itu untuk produksi multi-sekolah
> bisa dimigrasikan ke PostgreSQL — struktur tabelnya sudah relasional biasa.”

### “Bagaimana skema databasenya?”
> “Tabel inti: `classes`, `users` (siswa/guru/admin, terikat kelas), `sessions`,
> `tasks` (tugas kelas-wide), `task_status` (status tiap siswa per tugas),
> `notes`, `comments`, `notifications`, `reminders`, dan `schema_migrations`.
> Ada foreign key antar tabel, dan kolom unik untuk NIS dan email.”

### “Bagaimana migration-nya?”
> “Migration berupa file SQL manual `001` sampai `004` di folder `migrations/`,
> dicatat di tabel `schema_migrations` sehingga idempotent — dijalankan berkali-kali
> tidak merusak database. Dijalankan otomatis setiap server start.”

### “Mengapa NIP guru disimpan di kolom `nis`?”
> “Keputusan skema awal: kolom `nis` adalah identitas unik pengguna non-admin.
> Siswa memakai NIS, guru memakai NIP di kolom yang sama, tetap unik.
> Kalau ditanya lanjut: ia bisa dimigrasikan menjadi kolom `nip` terpisah kapan saja
> lewat satu file migration baru.”

### “Bagaimana mencegah data NIS/email ganda?”
> “Dua lapis: validasi di layanan registrasi dengan pesan jelas (mis. “gunakan NIS anda”,
> “email telah digunakan”), dan constraint `UNIQUE` di database sebagai pengaman terakhir.”

## D. Fitur & alur

### ⭐ “Bagaimana pembagian hak akses siswa, guru, admin?”
> “Siswa: membuat tugas kelasnya, mengubah status tugasnya sendiri, mengedit/menghapus
> tugas dan catatan miliknya sendiri, berkomentar. Tidak bisa mengubah milik siswa lain.
> Guru: membuat tugas, mengedit/menghapus tugas siswa di kelasnya (tanpa mengubah status
> milik siswa), melihat rekap, catatannya otomatis dibagikan ke forum.
> Admin: mengelola akun dan kelas, hanya membaca tugas dan forum, tidak bisa membuat
> atau mengubah unggahan. Semua dicek di server, bukan hanya disembunyikan tombolnya.”

### “Mengapa admin tidak boleh menulis?”
> “Sesuai kebutuhan: admin adalah pengelola sistem, bukan anggota forum kelas.
> Ini juga mengurangi risiko salah edit data pengguna. Admin tetap bisa membaca
> catatan yang dibagikan dan berkomentar.”

### “Bagaimana rekap guru bekerja? Mengapa tidak ada nilai?”
> “Rekap menampilkan matriks siswa × tugas dengan status sudah/belum terkumpul,
> diambil dari tabel `task_status`. Tidak ada skor karena kebutuhan awal adalah
> monitoring pengumpulan, bukan penilaian. Menambah kolom nilai nanti mudah.”

### “Bagaimana catatan pribadi dan forum bekerja?”
> “Catatan siswa secara default pribadi (hanya pemilik yang melihat).
> Pemilik bisa membagikannya ke forum kelas; setelah dibagikan, anggota kelas dan guru
> dapat melihat dan berkomentar, tapi hanya pemilik yang mengedit/menghapus.
> Catatan guru otomatis dibagikan.”

### ⭐ “Bagaimana sistem notifikasi dan email bekerja? Emailnya benar-benar terkirim?”
> “Dua kanal: notifikasi in-app di halaman `/notifications`, dan email ke sink.
> Saat unggahan tugas/catatan dibuat, semua anggota forum kelas diberi notifikasi;
> komentar memberi notifikasi ke pengunggah. Untuk email, saat ini memakai sink file
> `data/mail.log` (dan memory sink di test) — sengaja, supaya tidak ada email nyata
> yang terkirim saat demo/test. Struktur pengirimannya sudah berupa interface sink,
> jadi mengganti ke SMTP sungguhan nanti tinggal mengisi satu implementasi.”

### ⭐ “Bagaimana pengingat tenggat bekerja?”
> “Ada fungsi murni penghitung jadwal dan scheduler yang berjalan tiap 60 detik.
> Aturannya (zona WIB): pengingat harian pukul 09:00 sampai sebelum H-1, H-1 satu kali,
> lalu H+1 tiga kali pada +1 jam, +6 jam, +12 jam — hanya jika tugas belum selesai.
> Tugas yang dibuat kurang dari 24 jam sebelum tenggat tetap diberi catch-up.
> Pengiriman dicatat di tabel `reminders` sehingga idempotent: scheduler dijalankan
> dua kali tidak mengirim dobel. Untuk demo ada mode presentasi yang mempersingkat
> jendela menjadi hitungan menit.”

## E. Keamanan

### ⭐ “Bagaimana keamanan password?”
> “Password tidak disimpan sebagai teks. Di-hash dengan scrypt (bawaan Node crypto)
> memakai salt acak 16 byte per pengguna, hasil hash disimpan format
> `scrypt:salt:hash`. Saat verifikasi dibandingkan dengan `timingSafeEqual` agar
> tahan serangan timing. Password salah ditolak dan tidak membuat sesi.”

### “Bagaimana sesi/login diamankan?”
> “Setelah login dibuat token acak 32 byte (`crypto.randomBytes`) yang disimpan di
> tabel `sessions` dengan masa berlaku 7 hari. Token dikirim sebagai cookie
> `HttpOnly` (tidak bisa dibaca JavaScript) dan `SameSite=Lax`. Logout menghapus
> baris sesi di database dan membersihkan cookie, jadi token lama tidak bisa dipakai lagi.
> Sesi kedaluwarsa diperiksa di query (timestamp `expires_at`).”

### ⭐ “Bagaimana mencegah CSRF dan XSS?”
> “CSRF: semua request POST dicek `Origin`/`Referer`-nya — host harus sama dengan host
> aplikasi, selain itu ditolak 403. Jadi situs lain tidak bisa menembak form dari luar.
> XSS: semua data pengguna yang ditampilkan dilewatkan `escapeHtml()`, jadi teks seperti
> `<script>` akan tampil sebagai teks, bukan menjalankan kode.”

### “Apa yang terjadi jika siswa luar kelas mengakses tugas kelas lain?”
> “Ditolak di server berdasarkan `class_id` pengguna dan visibilitas tugas/catatan.
> Ini termasuk yang diuji di matriks otorisasi.”

## F. Pengujian

### ⭐ “Bagaimana Anda menguji aplikasi ini?”
> “Ada 77 test otomatis dengan `node:test` bawaan Node. Setiap test memakai file
> database sementara yang terisolasi, email memakai test sink (bukan email nyata),
> dan pengingat memakai clock suntikan (injected clock) agar jadwalnya deterministik.
> Cakupannya: unit (validasi, password, jadwal pengingat), integrasi HTTP, end-to-end
> alur siswa, guru, admin, matriks otorisasi dan CSRF/sesi, sampai test aset statis UI.
> Perintahnya cukup `npm test`.”

### “Mengapa database test berupa file sementara, bukan in-memory?”
> “Agar perilakunya sama persis dengan database asli (file SQLite), termasuk constraint
> dan migration, tetapi tetap terisolasi antar-test dan dibersihkan setelah selesai.”

## G. Tampilan / UI

### “Bagaimana tampilannya di HP dan laptop?”
> “Responsif: di desktop ada top bar, di mobile berubah menjadi navigasi bawah.
> Ada animasi parallax halus dan kartu glassmorphism, ilustrasi Lottie untuk kondisi
> kosong, dan animasi dimatikan bila pengguna mengaktifkan `prefers-reduced-motion`.
> Semua aset lokal, tidak bergantung CDN, jadi tetap tampil tanpa internet.”

## H. Kelemahan dan pengembangan lanjut

### ⭐ “Apa kelemahan aplikasi ini saat ini? Jawab jujur.”
> “Pertama, email masih ke sink file, belum SMTP sungguhan — memang disengaja untuk
> scope demo/test, tinggal diimplementasikan sink SMTP-nya.
> Kedua, SQLite single-writer: cukup untuk satu kelas/lokal, untuk ribuan pengguna
> bersamaan perlu PostgreSQL. Ketiga, belum ada pagination daftar, upload lampiran,
> reset password lewat email, dan rate limiting login. Keempat, migrasi masih SQL manual
> sederhana. Semua itu pengembangan lanjutan yang sudah saya petakan.”

### “Kalau aplikasi ini dikembangkan lebih lanjut, apa rencananya?”
> “Prioritas: (1) SMTP sungguhan dan reset password, (2) lampiran tugas,
> (3) pagination dan pencarian, (4) notifikasi real-time, (5) pindah ke PostgreSQL
> bila pengguna bertambah banyak. Struktur layanan yang terpisah membuat perubahan
> ini bisa dilakukan bertahap tanpa menulis ulang.”

### “Apa kesulitan terbesar selama pengerjaan?”
> “Ada dua. Pertama, konsistensi matriks izin: aturan siswa/guru/admin dan privat/forum
> harus sama di semua route — saya atasi dengan fungsi izin terpusat
> (`canViewTask`, `canEditNote`, dst) dan test matriks. Kedua, jadwal pengingat yang
> idempotent dengan zona waktu WIB dan kasus tugas dibuat kurang dari 24 jam —
> diatasi dengan fungsi murni penghitung slot plus clock suntikan saat test.
> Satu lagi yang praktis: bentrok port saat demo (`EADDRINUSE`), diatasi dengan
> mematikan proses lama dan menjalankan satu instance — plus file `MULAI-PRESENTASI.bat`.”

---

## Pertanyaan jebakan (jawaban aman)

- **“Kenapa saat dibuka `localhost:3000` muncul 404?” (dulu)**
  > “Route `/` memang tidak mendefinisikan halaman; sekarang sudah diarahkan redirect ke
  > `/login` atau `/dashboard` sesuai sesi, supaya tidak membingungkan pengguna.”
- **“Kenapa di VS Code muncul Problems 32 padahal katanya selesai?”**
  > “Itu peringatan Spell Checker berbahasa Inggris terhadap kata Bahasa Indonesia
  > seperti ‘Tugas’ dan ‘Matematika’ — bukan error kode. Sudah saya nonaktifkan khusus
  > workspace ini di `.vscode/settings.json`, dan `npm test` tetap 77/77 lulus.”
- **“Datanya di mana? Kalau laptop ganti bagaimana?”**
  > “Database SQLite satu file di `data/app.db`. Untuk pindah laptop tinggal salin folder
  > proyek dan jalankan `npm run seed`, atau salin file `.db`-nya langsung.”
- **“Ini dibuat sendiri atau pakai template/framework?”**
  > “Dibangun dari awal dengan Node.js bawaan. Satu-satunya library eksternal adalah
  > `lottie-web` untuk animasi, itu pun file lokal di folder `public/vendor`.”

## Penutup 20 detik (kalimat terakhir yang aman)

> “Kesimpulannya, aplikasi ini memenuhi kebutuhan pengelolaan tugas satu kelas:
> tiga peran dengan hak yang jelas, tugas dan forum yang aman per kelas, notifikasi
> dan pengingat otomatis, terhubung ke database SQLite, dan teruji otomatis sebanyak
> 77 test. Pengembangan berikutnya adalah email sungguhan dan skalabilitas pengguna.”

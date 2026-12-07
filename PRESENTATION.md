# Presentasi — To-Do List Kelas

File ini adalah rencana presentasi 10 menit plus skrip latihan. Aplikasinya sudah lengkap untuk satu kelas dengan peran siswa, guru wali, dan admin.

## Yang ingin disampaikan

Aplikasi ini membantu satu kelas mengelola tugas, catatan forum, komentar, notifikasi, pengingat email, dan rekap guru. Fokusnya adalah alur nyata, bukan fitur kosong: akses dibatasi per kelas/peran, pengingat tidak mengirim duplikat, dan admin hanya membaca forum.

## Slide 1 — Judul dan masalah (1 menit)

**Isi slide:**

- To-Do List Kelas
- Satu kelas, banyak tugas, catatan, dan tenggat
- Masalah: data tersebar, status pengumpulan sulit dilihat guru, dan siswa lupa tenggat.

**Bicara:** "Kelas ini butuh tempat tugas dan catatan bersama yang jelas. Guru perlu melihat siapa sudah mengumpulkan tanpa harus bertanya langsung. Siswa perlu tahu tenggat dan pengingat."

## Slide 2 — Solusi dan fitur utama (1,5 menit)

**Isi slide:**

- Peran: siswa, guru wali, admin.
- Tugas kelas-wide: buat, filter, ubah status, edit/hapus sesuai izin.
- Catatan: privat vs forum; guru otomatis berbagi; komentar.
- Rekap guru: per siswa status kumpul/belum, tanpa skor/nilai.
- Notifikasi in-app + email ke sink lokal.
- Pengingat normal dan mode presentasi.

**Bicara:** "Aplikasi dibangun dari bawah: HTTP Node.js, SQLite, sesi di database, lalu fitur tugas, forum, notifikasi, pengingat, dan admin."

## Slide 3 — Alur siswa (2 menit)

**Isi slide:**

1. Daftar dengan NIS, email, dan kode kelas.
2. Login dan lihat dashboard.
3. Filter tugas per status dan mata pelajaran.
4. Ubah status sendiri setelah mengumpulkan.
5. Buat catatan privat, lalu bagikan ke forum.
6. Berkomentar pada catatan forum; notifikasi ke pemilik.

**Bicara:** "Di `/login` siswa masuk. Di `/tasks`, siswa bisa filter dan mengubah statusnya sendiri. Di `/notes`, catatan privat tidak terlihat kelas sampai dibagikan; setelah dibagikan, kelas bisa membaca dan berkomentar. Notifikasi muncul di `/notifications` dan emailnya masuk ke sink."

## Slide 4 — Alur guru dan rekap (2 menit)

**Isi slide:**

1. Login guru dengan NIP.
2. Lihat tugas kelas.
3. Buat/unggah tugas guru.
4. Ubah tugas siswa bila perlu, tetapi tidak boleh mengubah status siswa.
5. Buka `/tasks/recap` untuk status per siswa.

**Bicara:** "Guru bisa mengelola tugas siswa, termasuk mengubah judul/mata pelajaran/tenggat, tapi status pengumpulan milik siswa. Rekap guru menampilkan status per siswa dan sengaja tidak menampilkan skor atau nilai."

## Slide 5 — Forum, notifikasi, dan pengingat (2 menit)

**Isi slide:**

- Notifikasi: unggahan tugas/catatan ke seluruh forum kelas; komentar ke pengunggah.
- Email: sink test lokal, bukan email nyata saat demo.
- Pengingat normal: harian sampai H-1, H-1 sekali, H+1 tiga kali (+1/+6/+12 jam).
- Tugas dibuat <24 jam tetap dapat catch-up; tugas selesai tidak dipengingat.
- Mode presentasi: H-1 2 menit; H+1 +1/+2/+3 menit.
- Idempoten: tidak ada pengiriman ganda; scheduler berjalan saat server hidup.

**Bicara:** "Notifikasi dan pengingat diuji dengan test sink dan clock palsu, jadi tidak ada email nyata. Mode presentasi memperpendek jendela agar latihan bisa berlangsung cepat, tetapi perilaku H-1/H+1 tetap diuji pada mode normal."

## Slide 6 — Keamanan dan uji (1,5 menit)

**Isi slide:**

- Sesi SQLite; password hash scrypt; cookie HttpOnly/SameSite.
- Matriks izin: siswa luar kelas, guru luar kelas, admin menulis ditolak.
- Admin baca tugas/catatan forum, tetapi tidak bisa membuat/mengubah/menghapus.
- CSRF/Origin pada POST; logout mematikan sesi.
- `npm test`: 77 tes, termasuk E2E siswa/guru/notifikasi/pengingat, matriks otorisasi, dan aset statis UI.

**Bicara:** "Keamanan bukan tambahan: izin kelas dan peran dipakai di jalur aksi, bukan hanya tampilan. Test memastikan kasus tidak sah ditolak dan data tidak berubah."

## Slide 7 — Demo cepat (2 menit)

**Persiapan:**

```bash
cd app
npm run demo:presentation
```

Buka `http://localhost:3100`. Hentikan server dan hapus `data/presentation.db` + `data/presentation-mail.log` jika ingin state fresh.

**Akun:**

- Siswa: `12345/2025.001` / `siswa123`
- Guru: `1998000001` / `guru123`
- Admin: `admin` / `admin123`

**Urutan demo:**

1. Admin: buka `/admin`, tunjukkan ringkasan akun/kelas/forum; coba aksi menulis di halaman forum, tunjukkan ditolak.
2. Guru: login `/login/guru`, buat tugas, lalu buka `/tasks/recap`.
3. Siswa: login, filter tugas, ubah status selesai, buat catatan privat, bagikan ke forum, dan berkomentar.
4. Buka `/notifications` siswa dan/atau guru; tunjukkan notifikasi.
5. Tunggu/tunjukkan `data/presentation-mail.log` untuk bukti email ke sink. Jika ingin cepat, gunakan mode presentasi (H-1 2 menit, H+1 +1/+2/+3 menit) dan jendela 5 menit dari `Tugas Presentasi`.

**Jika ada pertanyaan teknis:**

- Server: `node:http`, tanpa framework.
- Database: `node:sqlite`, file SQLite.
- Test: `node:test`, DB terisolasi per tes, email ke memory/file sink, pengingat dengan clock bisa disuntikkan.
- Run: `npm test` untuk seluruh test, `npm run demo:presentation` untuk latihan presentasi.

## Slide 8 — Kesimpulan (30 detik)

**Isi slide:**

- Alur siswa, guru, dan admin sudah end-to-end.
- Notifikasi, pengingat, dan rekap bekerja bersama.
- Uji otomatis mencakup E2E, otorisasi, dan mode presentasi.
- Langkah berikutnya: email nyata, deployment, dan perbaikan UX — bukan menambah fitur dasar.

**Bicara:** "Inti selesainya adalah alur yang bisa dijalankan ulang dengan data demo. Untuk produksi, kredensial demo harus diganti dan email perlu provider nyata; untuk sekarang semua yang dibutuhkan presentasi sudah siap."

## Checklist saat presentasi

- [ ] `npm run demo:presentation` menyala tanpa error.
- [ ] `data/presentation-mail.log` terbentuk dan berisi email test.
- [ ] Admin, guru, dan siswa login dengan akun demo.
- [ ] `/tasks/recap` menampilkan status per siswa.
- [ ] Notifikasi muncul setelah komentar/pembagian catatan.
- [ ] `npm test` masih 77/77 sebelum mulai.
- [ ] Jangan memasukkan kredensial demo ke file yang dipublikasikan.

## Catatan batas

- Email demo ditulis ke log lokal; tidak ada provider email nyata.
- Kredensial demo hanya untuk latihan.
- Aplikasi memakai satu kelas demo; bukan produksi multi-instansi.
- Mode presentasi memang mengubah jendela pengingat; mode normal tetap diuji terpisah.
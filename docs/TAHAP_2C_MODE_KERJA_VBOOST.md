# Tahap 2C — Mode Kerja VBoost

Mode Kerja VBoost adalah pendamping manual untuk cabinet VBoost. Tahap ini berbeda dari rencana Tahap 3 cloud database/sinkronisasi; Tahap 3 belum dimulai.

## Tujuan

Membantu pengguna mengerjakan tugas dari cabinet dengan lebih teratur:

- mencatat tugas Instagram, TikTok, Telegram, YouTube, Surfing, dan Other tasks;
- membaca teks kartu tugas yang disalin pengguna menjadi pratinjau yang dapat diedit;
- menyusun antrean berdasarkan status, reward USD, dan slot tersisa;
- menyediakan checklist pengerjaan manual;
- menyimpan catatan/screenshot bukti secara lokal;
- memantau status `In progress`, bukti siap, bukti terkirim, `In review`, `Paid`, `Rejected`, dan appeal;
- menghitung potensi reward dan total Paid dari catatan lokal;
- membandingkan total Paid lokal dengan target payout pribadi yang dapat diubah;
- mengekspor dan mengimpor backup khusus Mode Kerja VBoost.

## Batas yang harus dipahami

Aplikasi ini **tidak terhubung langsung ke akun VBoost**.

Aplikasi tidak:

- mengambil daftar tugas dari cabinet;
- menekan `Start` atau `Visit`;
- melakukan Like, Follow, Comment, Join, Reaction, View, Subscribe, atau Visit;
- menjalankan auto-surf;
- menyelesaikan captcha;
- mengirim screenshot atau bukti ke cabinet;
- membaca saldo Main/Ad;
- menyimpan password, cookie, token, atau sesi VBoost/media sosial.

Pengguna tetap:

1. memilih tugas di cabinet;
2. menekan `Start`/`Visit` sendiri;
3. mengerjakan tugas manual di aplikasi/situs resmi dengan akun tertaut yang benar;
4. menyiapkan bukti;
5. mengirim bukti sendiri di cabinet;
6. memeriksa status akhir di cabinet, terutama `History & appeals`.

Tampilan persis setelah `Start` ditekan—termasuk timer dan formulir bukti cabinet—belum diverifikasi dalam pengembangan tahap ini karena memulai tugas memerlukan izin terpisah. Karena itu aplikasi menyediakan checklist umum dan kolom URL/instruksi yang dapat diisi setelah pengguna melihat tampilan cabinet sendiri.

## Cara pakai berdampingan dengan cabinet

### 1. Buka cabinet dan pilih tugas

Buka menu **Kerja VBoost**, lalu gunakan tombol **Buka cabinet VBoost** atau tombol **Buka cabinet** pada kartu untuk menuju bagian yang relevan:

- Instagram
- TikTok
- Telegram
- YouTube
- Surfing
- Other tasks

Periksa akun tertaut aktif, aksi, target, reward USD, dan slot tersisa/total.

### 2. Salin detail kartu

Salin teks kartu tugas dari cabinet, kembali ke aplikasi, tempel pada **Tambah Cepat dari Cabinet**, lalu tekan **Baca teks & buat pratinjau**.

Parser mencoba membaca:

- platform;
- aksi;
- judul/target;
- URL target;
- reward `$...` atau USD;
- slot `sisa/total`;
- durasi detik;
- label akun tertaut bila tertulis;
- kebutuhan screenshot.

Hasil parser tidak langsung disimpan. Periksa dan edit pratinjau, centang konfirmasi, lalu tekan **Simpan ke antrean**. Form manual tetap tersedia bila teks cabinet tidak lengkap.

### 3. Tekan Start/Visit sendiri

Saat siap mengerjakan, tekan `Start` atau `Visit` sendiri di cabinet. Setelah itu kembali ke aplikasi dan tekan **Saya sudah Start** atau **Saya sudah Visit**, lalu centang konfirmasi.

Status lokal tidak boleh diubah sebelum langkah cabinet benar-benar dilakukan.

### 4. Kerjakan manual dan siapkan bukti

Kerjakan tugas di aplikasi/situs resmi. Perhatian khusus:

- **Instagram:** siapkan screenshot bukti; cabinet menyatakan pemeriksaan AI sekitar 1 menit.
- **Telegram:** jangan keluar dari channel/grup terlalu cepat karena reward dapat dibatalkan.
- **Surfing:** hanya satu kunjungan aktif. Gunakan timer lokal hanya sebagai pengingat durasi, tunggu di situs tujuan, lalu selesaikan captcha keluar sendiri.
- **Other tasks:** baca deskripsi bebas dengan teliti; sebagian tugas meminta registrasi, review/install aplikasi, dan screenshot.

Pada **Detail & Bukti Lokal**, simpan catatan dan/atau screenshot yang sudah dikompresi dan divalidasi. Bukti lokal ini tidak otomatis terkirim ke cabinet.

### 5. Submit bukti di cabinet

Kirim bukti sendiri melalui cabinet. Setelah benar-benar terkirim, tandai **Bukti sudah dikirim** di aplikasi dan centang konfirmasi.

### 6. Pantau hasil

Sesuaikan status lokal dengan cabinet:

- `In review` bila sedang ditinjau;
- `Paid` bila cabinet menampilkan sudah dibayar;
- `Rejected` bila ditolak, beserta alasan dari cabinet;
- `Appeal` setelah appeal diajukan sendiri;
- antre ulang bila ingin membuat catatan pengerjaan baru.

Sesi `Paid` terkunci agar total Paid lokal tidak berubah sembarangan; hanya catatan pribadi yang masih dapat diubah.

## Ringkasan reward dan target payout

Reward disimpan sebagai USD desimal hingga 6 angka desimal efektif. Ringkasan memisahkan:

- potensi antre;
- reward sedang dikerjakan/bukti siap;
- reward terkirim/in review/appeal;
- total Paid dari catatan lokal;
- jumlah sesi per status.

Target payout adalah target pribadi yang dapat diubah pengguna. Nilai awal dan progresnya bukan saldo VBoost, bukan koneksi ke saldo Main, dan bukan klaim minimum payout resmi.

## Penyimpanan dan backup

Data Mode Kerja VBoost disimpan terpisah dari data lama pada key browser:

```text
vboost_work_v1
```

Pemisahan ini menjaga data dan backup Tahap 1, 2A, dan 2B tetap kompatibel.

Perlindungan penyimpanan meliputi:

- validasi ketat platform, aksi, status, URL, reward, slot, durasi, teks, dan screenshot;
- screenshot hanya JPEG/PNG/WebP base64 dengan magic bytes valid;
- penulisan `localStorage` dengan read-back;
- rollback state bila penulisan gagal;
- data rusak disalin ke key cadangan sebelum data utama boleh ditimpa;
- ekspor/impor JSON khusus Mode Kerja dengan validasi ketat dan penolakan field asing.

Impor Mode Kerja mengganti seluruh data Mode Kerja saat ini setelah validasi berhasil. Ekspor salinan terlebih dahulu bila data saat ini masih diperlukan.

## Pengujian

```bash
node --test tests/*.test.mjs
```

Pengujian Tahap 2C mencakup parser platform/aksi/reward/slot/durasi, validasi URL dan screenshot, reward enam desimal, ringkasan, transisi status dan syarat bukti, urutan antrean, data rusak, kegagalan penyimpanan, ekspor/impor, checklist, timer surfing pada UI, dan perlindungan XSS.

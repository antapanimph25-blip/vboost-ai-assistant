# Rencana Pengerjaan — VBOOST AI ASSISTANT

Dokumen ini memandu pengembangan aplikasi **VBOOST AI ASSISTANT** dari tahap MVP hingga pengembangan lanjutan, dirancang agar mudah dipahami pemula dan nyaman digunakan melalui perangkat **Android**.

---

## 1. Tujuan Proyek
Membangun asisten pengelolaan tugas VBoost berbasis web dashboard yang:
- Membantu membaca, mengelompokkan, dan melacak tautan tugas **Like** dan **Follow**.
- Mendukung 4 platform utama: **YouTube**, **Instagram**, **TikTok**, dan **Threads**.
- Mencatat status tugas secara akurat (`Pending`, `In Progress`, `Completed`) beserta **reward** dan **riwayat aktivitas**.
- Menjamin keamanan pengguna (tanpa password/OTP, tanpa session cookie, tanpa bot/otomasi massal).
- Bekerja mulus di layar HP Android maupun desktop.

---

## 2. Prinsip Keamanan & Kepatuhan (Wajib)
1. **Tanpa Otomasi Massal:** Tidak ada fitur auto-like, auto-follow, bot engagement, atau klik otomatis.
2. **Konfirmasi Eksplisit Pengguna:** Setiap tindakan Like/Follow harus dikonfirmasi secara manual oleh pengguna sebelum dan sesudah dilakukan.
3. **Bukti Valid Sebelum Klaim Selesai:** Status `Completed` terkunci secara sistem hingga pengguna mencentang konfirmasi manual **dan** melampirkan bukti (catatan verifikasi, tautan bukti, atau tangkapan layar).
4. **Zero Credential Policy:** Tidak pernah meminta password, OTP, PIN, cookie sesi, atau token login akun media sosial.
5. **Integrasi Resmi:** Tautan dibuka langsung menuju situs/aplikasi resmi platform (`https://`). Integrasi metadata di masa depan hanya memakai API resmi yang diizinkan.

---

## 3. Tahapan Pengerjaan (Roadmap)

### Tahap 1 — Fondasi & Dokumentasi (Selesai di MVP ini)
- Struktur folder proyek yang rapi dan mudah dipahami tanpa proses build rumit.
- Rencana pengerjaan (`docs/RENCANA_PENGERJAAN.md`).
- Skema database relasional (`database/schema.sql` & `docs/STRUKTUR_DATABASE.md`).
- Panduan desain UI/UX (`docs/DESAIN_DASHBOARD.md`).

### Tahap 2 — MVP Dashboard Berbasis Web (Selesai di MVP ini)
- **Dashboard Utama:** Ringkasan KPI (Total Tugas, Menunggu, Sedang Dikerjakan, Selesai Terverifikasi, Total Reward).
- **Pembaca & Pengelompok Tautan Cerdas:** Tempel satu atau banyak tautan sekaligus → otomatis mendeteksi platform, jenis konten (video/shorts/reel/post/profil/thread), saran tindakan (Like/Follow), membersihkan parameter pelacak, dan mendeteksi duplikat.
- **Daftar Tugas per Platform:** Filter cepat YouTube, Instagram, TikTok, Threads + filter status + pencarian + pengurutan.
- **Alur Status Terverifikasi:**
  - `Pending` → Konfirmasi buka tautan → `In Progress`
  - `In Progress` → Konfirmasi manual + bukti valid + konfirmasi nominal reward → `Completed`
- **Pencatatan Reward:** Membedakan estimasi reward dan reward aktual yang diterima.
- **Riwayat Tugas & Audit Trail:** Mencatat setiap perubahan status, waktu, dan catatan bukti secara kronologis.
- **Statistik Visual:** Grafik ringkas distribusi status, tugas/reward per platform, dan tren 7 hari terakhir.
- **Responsif Android & PWA-ready:** Navigasi bawah ramah jempol (thumb-friendly), manifest web app agar bisa ditambahkan ke layar utama Android.
- **Backup & Pulihkan JSON:** Karena MVP menyimpan data secara lokal di browser (`localStorage`), tersedia ekspor/impor file JSON agar data aman saat ganti HP atau hapus cache.

### Tahap 2B — AI Task Manager Lokal
- Memahami instruksi tugas bahasa Indonesia secara lokal berbasis aturan.
- Mengelompokkan tugas berdasarkan platform dan jenis Like/Follow.
- Menyusun antrean dan rekomendasi urutan pengerjaan manual.
- Menampilkan ringkasan Pending, In Progress, dan Completed.
- Menghitung estimasi reward hanya dari data tugas yang tersedia dan memisahkan satuan Poin, Rp, dan Coin.
- Meminta konfirmasi sebelum menyimpan usulan tugas baru.
- Belum menghubungkan model AI/API eksternal dan tidak melakukan Like/Follow otomatis.
- Dokumentasi: `docs/TAHAP_2B_AI_TASK_MANAGER.md`.

### Tahap 2C — Mode Kerja VBoost
- Pendamping manual untuk cabinet VBoost: Instagram, TikTok, Telegram, YouTube, Surfing, dan Other tasks.
- Parser tempel teks kartu tugas menjadi pratinjau yang dapat diedit dan memerlukan konfirmasi sebelum disimpan.
- Antrean berdasarkan status, reward USD desimal, dan slot tersisa; checklist Start/Visit, pengerjaan manual, bukti, submit, dan pemantauan hasil.
- Status lokal Antre, In progress, Bukti siap, Bukti terkirim, In review, Paid, Rejected, dan Appeal dengan transisi berkonfirmasi.
- Catatan/screenshot bukti lokal tervalidasi, timer surfing manual, ringkasan USD, target payout pribadi, serta ekspor/impor JSON terpisah.
- Tidak terhubung langsung ke akun VBoost: tidak mengambil tugas, menekan Start/Visit, melakukan aksi sosial, menyelesaikan captcha, membaca saldo, atau mengirim bukti.
- Dokumentasi: `docs/TAHAP_2C_MODE_KERJA_VBOOST.md`.

### Tahap 3 — Peningkatan Lanjutan (Opsional Masa Depan)
- Migrasi penyimpanan dari `localStorage` ke cloud database (**Supabase PostgreSQL** atau **SQLite/PocketBase**) menggunakan skema `database/schema.sql`.
- Autentikasi akun **khusus untuk aplikasi VBoost Dashboard** (terpisah dari akun media sosial, tanpa meminta password sosmed).
- Integrasi **API resmi read-only** (contoh: YouTube Data API v3 oEmbed / metadata publik melalui server proxy aman) untuk menampilkan judul/nama channel secara otomatis.
- Penyimpanan gambar bukti ke cloud object storage terenkripsi dengan kebijakan retensi data.
- Pengingat jadwal harian (notifikasi opsional browser) untuk tugas `Pending`.

---

## 4. Struktur Proyek

```text
vboost-ai-assistant/
├── index.html                  # Halaman utama aplikasi dashboard (HTML semantik)
├── manifest.json               # Konfigurasi agar bisa dipasang di layar utama Android
├── README.md                   # Panduan lengkap berbahasa Indonesia untuk pemula
├── assets/
│   └── icon.svg                # Ikon aplikasi vektor tajam
├── css/
│   └── styles.css              # Sistem desain responsif Android-first (Vanilla CSS)
├── js/
│   ├── config.js               # Konfigurasi platform, status, aturan & tautan resmi
│   ├── linkParser.js           # Mesin pembaca, pembersih & pengelompok tautan tugas
│   ├── taskManager.js          # Task Manager lokal berbasis aturan
│   ├── vboostWork.js           # Mode Kerja VBoost manual + penyimpanan terpisah
│   ├── storage.js              # Penyimpanan lokal mengikuti skema database + validasi bukti
│   ├── ui.js                   # Render komponen dashboard, grafik SVG, modal & notifikasi
│   └── app.js                  # Pengendali utama interaksi pengguna & navigasi tab
├── database/
│   └── schema.sql              # Skema database SQL (PostgreSQL / Supabase ready)
└── docs/
    ├── RENCANA_PENGERJAAN.md   # Dokumen rencana pengerjaan (file ini)
    ├── STRUKTUR_DATABASE.md    # Dokumentasi tabel, relasi & diagram ERD
    └── DESAIN_DASHBOARD.md     # Prinsip desain UI/UX & arsitektur layar Android
```

---

## 5. Mengapa Teknologi Tanpa Build (HTML + CSS + JS Murni)?
Sebagai pemula yang bekerja dari Android:
- **Tidak perlu install Node/npm rumit** untuk menjalankan atau mengedit kode.
- **Bisa langsung di-host gratis** di GitHub Pages dari cabang `main`.
- **Cepat dan ringan** di jaringan seluler Android.
- **Mudah dipelajari** karena setiap file punya satu tugas yang jelas.

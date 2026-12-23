# VBOOST AI ASSISTANT

Web dashboard asisten pengelolaan tugas **Like** dan **Follow** untuk **YouTube**, **Instagram**, **TikTok**, dan **Threads**. Dirancang khusus agar **mudah dipakai pemula**, **nyaman di HP Android**, dan **aman tanpa bot otomatis**.

---

## Fitur Tahap 1 (MVP)

- **Dashboard Utama:** Ringkasan total tugas, status aktif, selesai terverifikasi, total reward, dan progres per platform.
- **Pembaca & Pengelompok Tautan Cerdas:** Tempel 1 atau banyak tautan sekaligus (termasuk salinan pesan dari WhatsApp/Telegram) — otomatis mengenali platform, jenis konten (video, shorts, reels, post, profil, thread), saran aksi (`Like`/`Follow`), membersihkan parameter pelacak, dan mendeteksi duplikat.
- **Daftar Tugas per Platform:** Filter cepat untuk YouTube, Instagram, TikTok, Threads, status (`Pending`, `In Progress`, `Completed`), jenis tindakan (`Like` / `Follow`), serta kolom pencarian.
- **Alur Konfirmasi & Bukti Valid:**
  - `Pending` → Konfirmasi manual sebelum membuka tautan resmi → `In Progress`
  - `In Progress` → Centang konfirmasi manual + isi bukti (catatan / tautan bukti / screenshot) + sesuaikan reward → `Completed`
- **Pencatatan Reward & Buku Besar:** Satu tugas terverifikasi menghasilkan tepat satu catatan reward (bebas hitung ganda).
- **Riwayat Tugas (Audit Trail):** Rekam jejak lengkap perubahan status, waktu, dan reward.
- **Statistik Visual:** Grafik donat status, batang reward per platform, dan tren 7 hari terakhir.
- **Backup & Pulihkan JSON:** Ekspor dan impor data lokal agar aman saat ganti HP atau membersihkan browser.
- **Responsif Android & PWA-ready:** Navigasi bawah ramah jempol dan `manifest.json` untuk dipasang ke layar utama Android.

---

## Tahap 2B — AI Task Manager Lokal

- **Instruksi Bahasa Indonesia:** Minta antrean, ringkasan, pengelompokan platform/Like/Follow, atau strategi urutan pengerjaan.
- **Antrean & Rekomendasi:** Tugas In Progress didahulukan, lalu diurutkan secara seimbang, berdasarkan reward dalam satuan yang sama, usia tugas, platform, atau jenis tindakan.
- **Reward Berdasarkan Data:** Estimasi hanya dihitung dari tugas tersimpan dan dipisahkan menurut Poin, Rp, dan Coin.
- **Konfirmasi Perubahan:** Usulan tugas baru dari instruksi hanya disimpan sebagai Pending setelah ditinjau dan dikonfirmasi pengguna.
- **Bukan Integrasi AI Eksternal:** Mode saat ini adalah mesin lokal berbasis aturan di browser. Belum ada model AI/API yang terhubung, tidak ada data yang dikirim keluar, dan Like/Follow tetap manual.

Dokumentasi lengkap: [Tahap 2B — AI Task Manager Lokal](docs/TAHAP_2B_AI_TASK_MANAGER.md).

---

## Tahap 2C — Mode Kerja VBoost

- **Pendamping Manual Cabinet:** Menu **Kerja VBoost** membantu mencatat tugas Instagram, TikTok, Telegram, YouTube, Surfing, dan Other tasks dari cabinet.
- **Tambah Cepat:** Tempel teks kartu tugas untuk membuat pratinjau platform, aksi, target, reward USD desimal, slot, durasi, dan kebutuhan bukti. Pratinjau selalu dapat diedit dan memerlukan konfirmasi sebelum disimpan.
- **Antrean & Checklist:** Bukti siap/In progress didahulukan; antrean berikutnya diurutkan berdasarkan reward dan slot. Checklist memandu Start/Visit, pengerjaan manual, bukti, submit, dan pemantauan hasil.
- **Status Cabinet:** Catat In progress, bukti siap, bukti terkirim, In review, Paid, Rejected, dan appeal berdasarkan status yang benar-benar tampil di cabinet.
- **Bukti Lokal & Timer Surfing:** Simpan catatan/screenshot tervalidasi dan gunakan timer lokal sebagai pengingat durasi surfing.
- **Ringkasan USD:** Potensi antre, reward aktif, terkirim/review/appeal, total Paid lokal, dan progres target payout pribadi yang dapat diubah.
- **Backup Terpisah:** Data Mode Kerja disimpan pada key lokal terpisah dan memiliki ekspor/impor JSON sendiri agar backup lama tetap kompatibel.
- **Bukan Integrasi Langsung:** Aplikasi tidak mengambil tugas, menekan Start/Visit, melakukan aksi sosial, menyelesaikan captcha, membaca saldo, atau mengirim bukti ke VBoost. Semua langkah tersebut dilakukan pengguna sendiri di cabinet/aplikasi resmi.

Dokumentasi lengkap: [Tahap 2C — Mode Kerja VBoost](docs/TAHAP_2C_MODE_KERJA_VBOOST.md).

---

## Komitmen Keamanan

- **Tidak** melakukan Like atau Follow massal secara otomatis.
- **Tidak** menggunakan bot engagement palsu.
- **Tidak** pernah meminta password atau OTP akun media sosial.
- **Tidak** menyimpan session cookie atau token login secara tidak aman.
- **Tidak** mengklaim tugas `Completed` sebelum ada konfirmasi manual dan bukti yang valid.

---

## Dokumentasi Proyek

- [Rencana Pengerjaan](docs/RENCANA_PENGERJAAN.md)
- [Struktur Database](docs/STRUKTUR_DATABASE.md) & [`database/schema.sql`](database/schema.sql)
- [Desain Dashboard](docs/DESAIN_DASHBOARD.md)
- [Tahap 2B — AI Task Manager Lokal](docs/TAHAP_2B_AI_TASK_MANAGER.md)
- [Tahap 2C — Mode Kerja VBoost](docs/TAHAP_2C_MODE_KERJA_VBOOST.md)

---

## Cara Menggunakan dari Android (Tanpa Coding)

### Opsi 1 — Deploy Gratis di GitHub Pages (Paling Mudah)
1. Buka repositori `vboost-ai-assistant` di GitHub lewat browser Android.
2. Masuk ke **Settings → Pages**.
3. Pada bagian **Source**, pilih **Deploy from a branch** → branch `main` → folder `/ (root)` → klik **Save**.
4. Tunggu sekitar 1–2 menit. Buka tautan `https://<username>.github.io/vboost-ai-assistant/` di Google Chrome Android.
5. Ketuk menu titik tiga `⋮` di Chrome → pilih **Tambahkan ke layar utama (Add to Home screen)** agar terasa seperti aplikasi HP.

### Opsi 2 — Jalankan Secara Lokal (Laptop / Termux)
```bash
python3 -m http.server 8000
```
Lalu buka `http://localhost:8000` di browser Anda.

---

## Struktur Folder

```text
vboost-ai-assistant/
├── index.html          # Halaman utama aplikasi
├── manifest.json       # Konfigurasi layar utama Android (PWA)
├── assets/
│   └── icon.svg        # Ikon aplikasi
├── css/
│   └── styles.css      # Desain responsif Android-first
├── js/
│   ├── config.js       # Konfigurasi platform, ikon & data contoh
│   ├── linkParser.js   # Pembaca & pengelompok tautan otomatis
│   ├── dataValidation.js # Validasi ketat data lokal & backup
│   ├── taskManager.js  # Task Manager lokal berbasis aturan
│   ├── vboostWork.js   # Mode Kerja VBoost manual + backup terpisah
│   ├── storage.js      # Penyimpanan lokal + validasi bukti wajib
│   ├── ui.js           # Komponen tampilan & grafik SVG
│   └── app.js          # Logika interaksi & modal konfirmasi
├── tests/              # Pengujian keamanan, Task Manager & Mode Kerja
├── database/
│   └── schema.sql      # Skema SQL siap migrasi ke Supabase/PostgreSQL
└── docs/               # Rencana, struktur database & desain dashboard
```


---

## Pengujian

Jalankan seluruh pengujian regresi dengan Node.js:

```bash
node --test tests/*.test.mjs
```
<!- - deploy - ->

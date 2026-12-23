# Desain Dashboard — VBOOST AI ASSISTANT

Dokumen ini menjelaskan prinsip antarmuka (UI) dan pengalaman pengguna (UX) yang dioptimalkan untuk pengguna **Android** sekaligus nyaman di layar desktop.

---

## 1. Filosofi Visual
- **Bersih, Terang, dan Kontras Tinggi:** Latar belakang abu-abu dingin lembut (`#F4F6F9`) dengan kartu putih bersih (`#FFFFFF`) dan teks arang pekat (`#0F172A`) agar mudah dibaca di luar ruangan maupun ruangan redup pada layar HP Android.
- **Aksen Teal-Slate Profesional:** Warna utama `#0E5A6D` (tenang, terpercaya, fokus pada produktivitas). Menghindari warna neon berlebihan atau tema gelap ungu yang melelahkan mata.
- **Bahasa Status yang Jelas:**
  - `Pending` (Menunggu) — Kuning/Amber lembut (`#B45309` di atas `#FEF3C7`)
  - `In Progress` (Sedang Dikerjakan) — Biru terang bersih (`#1D4ED8` di atas `#DBEAFE`)
  - `Completed` (Selesai Terverifikasi) — Hijau emerald (`#047857` di atas `#D1FAE5`)
- **Tipografi Modern:**
  - `Plus Jakarta Sans` untuk judul, label, dan teks ramah pemula.
  - `JetBrains Mono` dengan angka sejajar (`tabular-nums`) untuk nilai reward, kode tugas, dan URL.

---

## 2. Navigasi Responsif (Android-First)

### Layar Android / HP (`< 900px`)
- **Header atas ringkas (56px):** Logo VBoost, judul halaman aktif, tombol cepat **Pengaturan & Keamanan** dan tombol **+**.
- **Konten 1 kolom:** Kartu statistik 2×2 yang ringkas, daftar tugas bertumpuk rapi dengan jarak nyaman dan area sentuh tombol minimal `44px`.
- **Navigasi Bawah (Bottom Bar):** 5 tab utama yang mudah dijangkau satu jempol:
  1. `Beranda` — Ringkasan KPI, progres hari ini, aksi cepat, tugas prioritas.
  2. `Tugas` — Daftar lengkap, filter platform (YouTube / Instagram / TikTok / Threads), filter status, pencarian.
  3. `Tambah` — Asisten pembaca & pengelompok tautan (bisa tempel 1 atau banyak tautan sekaligus).
  4. `Riwayat` — Log aktivitas kronologis & catatan bukti verifikasi.
  5. `Statistik` — Grafik SVG total tugas, reward per platform, dan tren 7 hari.

### Layar Desktop / Tablet (`≥ 900px`)
- **Sidebar kiri tetap (248px):** Brand, menu navigasi, tombol utama **Tambah Tautan Tugas**, dan kartu indikator keamanan (Zero Password / Manual Confirm).
- **Area konten utama (maks 1240px):** Grid KPI 4 kolom, grafik berdampingan, daftar tugas yang lapang tanpa bertumpuk.

---

## 3. Alur Pengguna Aman (Safe Task Workflow)

```mermaid
flowchart LR
    A["Tempel Tautan Tugas"] --> B["Deteksi Platform, Konten & Duplikat"]
    B --> C["Simpan sebagai Pending"]
    C --> D["Konfirmasi Buka Tautan Resmi"]
    D --> E["Status: In Progress"]
    E --> F["Like / Follow Manual di Aplikasi Resmi"]
    F --> G["Isi Bukti Valid + Konfirmasi Reward"]
    G --> H["Status: Completed & Reward Tercatat"]
```

---

## 4. Pencegahan Kesalahan Pemula
- Tidak ada istilah teknis membingungkan di tombol utama.
- Tautan panjang otomatis dipotong rapi namun tetap bisa disalin/dibuka dengan satu ketukan.
- Setiap tindakan hapus atau reset data contoh meminta konfirmasi dulu.
- Modal **Verifikasi & Selesaikan** memberi umpan balik jelas jika pengguna belum mencentang konfirmasi atau belum mengisi bukti valid.
- Saat aplikasi pertama kali dibuka, tersedia **Data Contoh** (ditandai jelas badge `Contoh`) agar pemula langsung bisa melihat cara kerja grafik dan alur tugas, lengkap dengan tombol **Hapus Data Contoh** kapan saja.

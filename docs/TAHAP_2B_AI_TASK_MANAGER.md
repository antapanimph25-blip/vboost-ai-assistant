# Tahap 2B — AI Task Manager Lokal

## Status integrasi AI

Tahap 2B menyediakan **Task Manager lokal berbasis aturan** untuk instruksi bahasa Indonesia.

Belum ada model AI, API AI, backend, atau layanan berbayar yang terhubung. Nama menu **AI Task Manager** menunjukkan arah produk dan batas arsitekturnya, bukan klaim bahwa inferensi AI sungguhan sudah berjalan.

Seluruh analisis dilakukan di browser pengguna:

- Tidak mengirim instruksi atau data tugas ke layanan eksternal.
- Tidak membutuhkan API key.
- Tidak melakukan Like/Follow otomatis.
- Tidak mengubah status tugas.
- Penambahan tugas hanya berupa usulan sampai pengguna mengonfirmasi.

## Kemampuan

Task Manager lokal dapat:

1. Memahami instruksi bahasa Indonesia sederhana, misalnya:
   - `Buat antrean tugas yang belum selesai, dahulukan reward terbesar.`
   - `Kelompokkan tugas pending berdasarkan platform dan jenis Like/Follow.`
   - `Ringkas tugas saya dan hitung estimasi reward yang belum selesai.`
   - `Tampilkan 5 tugas YouTube dan Instagram yang belum selesai, Like dulu.`
   - `Tambahkan tugas follow https://www.instagram.com/contoh reward Rp5.000.`
2. Mengenali platform YouTube, Instagram, TikTok, dan Threads.
3. Mengenali tindakan Like/Follow, termasuk kata `sukai`, `ikuti`, dan `subscribe`.
4. Mengenali status Pending, In Progress, Completed, dan tugas aktif/belum selesai.
5. Mengelompokkan tugas berdasarkan platform dan jenis tindakan.
6. Menyusun antrean dengan strategi:
   - Seimbang
   - Reward terbesar dalam satuan yang sama
   - Terlama
   - Terbaru
   - Kelompok platform
   - Like lebih dulu
   - Follow lebih dulu
7. Menampilkan ringkasan Pending, In Progress, dan Completed.
8. Menghitung estimasi reward aktif berdasarkan `estimatedReward` yang sudah tersimpan.
9. Memisahkan reward Poin, Rp, dan Coin.
10. Memberikan rekomendasi urutan pengerjaan beserta alasannya.
11. Mengusulkan penambahan tugas dari tautan di dalam instruksi.

## Reward

Task Manager tidak membuat reward fiktif.

- Estimasi antrean berasal dari nilai `estimatedReward` pada tugas tersimpan.
- Reward yang sudah tercatat berasal dari buku besar `rewardEntries`.
- Estimasi aktif dan reward tercatat ditampilkan terpisah.
- Poin, Rp, dan Coin tidak dijumlahkan atau dibandingkan sebagai satuan yang sama.
- Untuk tautan baru tanpa reward eksplisit, nilai default dari Pengaturan dipakai sebagai estimasi awal dan diberi peringatan bahwa nilai tersebut bukan janji pembayaran.

## Konfirmasi dan tindakan manual

Analisis, pengelompokan, antrean, dan rekomendasi tidak mengubah data.

Apabila instruksi berisi tautan tugas baru:

1. Task Manager menampilkan pratinjau usulan.
2. Duplikat ekuivalen dan tautan tidak valid ditandai.
3. Pengguna membuka modal peninjauan.
4. Pengguna mencentang konfirmasi.
5. Tugas disimpan sebagai `Pending` melalui lapisan penyimpanan Tahap 2A.

Setelah itu alur lama tetap berlaku:

```text
Pending
  → konfirmasi membuka tautan resmi
  → In Progress
  → Like/Follow manual di aplikasi resmi
  → konfirmasi selesai + bukti valid
  → Completed
```

Permintaan seperti `like semua otomatis`, `follow semua`, atau `selesaikan semua` tidak dijalankan. Task Manager hanya menawarkan antrean manual.

Permintaan hapus/reset juga tidak dijalankan dari instruksi. Pengguna diarahkan ke tombol dan modal konfirmasi yang sudah ada.

## Arsitektur

```text
js/taskManager.js
├── TASK_MANAGER_ENGINE_INFO
├── analyzeIndonesianInstruction()
├── buildTaskManagerPlan()
└── createTaskManagerEngine({ mode: 'local' })
```

- `analyzeIndonesianInstruction()` memahami maksud, filter, strategi, batas antrean, dan usulan penambahan.
- `buildTaskManagerPlan()` adalah fungsi murni untuk ringkasan, kelompok, antrean, dan rekomendasi.
- `createTaskManagerEngine()` adalah batas arsitektur mesin. Saat ini hanya mode `local` yang tersedia.
- `js/ui.js` merender halaman Task Manager dan ringkasan antrean di Dashboard.
- `js/app.js` menangani instruksi, contoh, modal konfirmasi, dan penyimpanan usulan melalui `addTasks()`.
- Validasi, duplikat ekuivalen, transaksi `localStorage`, bukti, dan reward tetap memakai perlindungan Tahap 2A.

## Keterbatasan

- Pemahaman bahasa masih berbasis kata kunci dan pola, bukan pemahaman semantik model bahasa.
- Instruksi ambigu dapat menghasilkan filter atau strategi yang tidak sesuai maksud pengguna; hasil pemahaman ditampilkan agar dapat diperiksa.
- Belum ada pembelajaran dari kebiasaan pengguna.
- Belum ada tenggat waktu, prioritas manual, target harian, atau estimasi durasi tugas.
- Antrean bersifat turunan dari data saat ini dan tidak disimpan sebagai urutan permanen.
- Tautan pendek TikTok belum dapat dipastikan ekuivalen dengan URL video panjang tanpa menyelesaikan redirect.
- Task Manager tidak memverifikasi Like/Follow langsung ke platform eksternal.
- Data contoh tetap ikut dalam ringkasan sampai pengguna menghapusnya, dan rekomendasi memberi peringatan tentang hal tersebut.

## Syarat sebelum integrasi AI sungguhan

Integrasi model/API AI hanya boleh ditambahkan setelah ada persetujuan terpisah mengenai:

- Penyedia dan biaya layanan.
- Backend/proxy aman agar API key tidak terekspos di GitHub Pages.
- Data apa saja yang boleh dikirim ke penyedia.
- Kebijakan privasi, retensi, dan penghapusan data.
- Batas tindakan yang boleh diusulkan AI.
- Konfirmasi pengguna sebelum perubahan penting.
- Pengujian keamanan, prompt injection, dan kegagalan layanan.

Sampai syarat tersebut dipenuhi, mode lokal berbasis aturan adalah implementasi yang aman dan kompatibel dengan GitHub Pages.

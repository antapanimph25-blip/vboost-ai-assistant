# Struktur Database — VBOOST AI ASSISTANT

Skema database dirancang dengan prinsip **sederhana, rapi, aman, dan bebas duplikasi**. Pada tahap MVP (browser lokal), data disimpan di `localStorage` menggunakan struktur JSON yang **persis mencerminkan** tabel-tabel pada [`database/schema.sql`](../database/schema.sql). Saat Anda siap beralih ke cloud (misalnya Supabase atau PostgreSQL), skema SQL tersebut dapat langsung dijalankan.

---

## Diagram Relasi Tabel (ERD)

```mermaid
erDiagram
    PLATFORMS ||--o{ TASKS : "memiliki"
    PLATFORMS ||--o{ REWARD_ENTRIES : "mencatat"
    PLATFORMS ||--o{ TASK_HISTORY : "merekam"
    TASKS ||--o{ TASK_PROOFS : "dibuktikan oleh"
    TASKS ||--o| REWARD_ENTRIES : "menghasilkan"
    TASKS ||--o{ TASK_HISTORY : "memiliki riwayat"

    PLATFORMS {
        varchar id PK "youtube | instagram | tiktok | threads"
        varchar name
        varchar official_domain
        varchar brand_color
        boolean is_active
    }

    TASKS {
        uuid id PK
        varchar platform_id FK
        varchar action_type "like | follow"
        varchar content_type "video | shorts | channel | reel | post | profile | thread"
        text raw_url
        text normalized_url
        varchar target_identifier
        varchar title
        text notes
        varchar status "pending | in_progress | completed"
        numeric estimated_reward
        numeric actual_reward
        boolean user_confirmed_open
        boolean user_confirmed_done
        boolean is_sample
        timestamptz started_at
        timestamptz completed_at
        timestamptz created_at
    }

    TASK_PROOFS {
        uuid id PK
        uuid task_id FK
        varchar proof_type "note | url | screenshot"
        text proof_reference
        varchar proof_mime
        numeric proof_size_kb
        timestamptz verified_at
    }

    REWARD_ENTRIES {
        uuid id PK
        uuid task_id FK
        varchar platform_id FK
        varchar action_type "like | follow"
        numeric amount
        varchar reward_unit
        timestamptz recorded_at
    }

    TASK_HISTORY {
        uuid id PK
        uuid task_id FK
        varchar task_title
        varchar platform_id FK
        varchar event_type
        varchar from_status
        varchar to_status
        numeric reward_delta
        text summary
        timestamptz occurred_at
    }
```

---

## Penjelasan Setiap Tabel

| Tabel | Fungsi Utama | Catatan Keamanan |
|---|---|---|
| `platforms` | Master 4 platform resmi (`YouTube`, `Instagram`, `TikTok`, `Threads`). | Hanya menyimpan domain resmi dan warna badge. |
| `app_settings` | Menyimpan preferensi pengguna (satuan reward, nilai default Like/Follow). | Tidak menyimpan kredensial/login media sosial. |
| `tasks` | Menyimpan setiap tugas Like/Follow, tautan asli, tautan bersih, status, dan konfirmasi pengguna. | Constraint unik `(normalized_url, action_type)` mencegah tugas ganda. |
| `task_proofs` | Menyimpan referensi bukti sebelum tugas dianggap `completed`. | Wajib ada minimal 1 bukti valid sebelum klaim selesai. |
| `reward_entries` | Buku besar (ledger) reward aktual yang benar-benar diterima setelah tugas selesai. | 1 tugas `completed` menghasilkan maksimal 1 catatan reward (mencegah hitung ganda). |
| `task_history` | Log aktivitas kronologis (dibuat, mulai dikerjakan, selesai terverifikasi, diubah, dihapus). | `ON DELETE SET NULL` agar jejak riwayat tetap terbaca meski tugas dihapus. |

---

## Pemetaan Penyimpanan MVP (`localStorage`)

Kunci penyimpanan lokal di browser Anda:
- `vboost_assistant_v1` — Menyimpan satu objek terstruktur berisi:
  - `version`: `"1.0.0"`
  - `settings`: `{ rewardUnit, defaultLikeReward, defaultFollowReward, requireProof }`
  - `tasks`: array objek tugas (sesuai kolom `tasks` + ringkasan `proof`)
  - `rewardEntries`: array buku besar reward
  - `history`: array log riwayat kronologis

> **Tips untuk Pemula:** Gunakan menu **Pengaturan → Ekspor Cadangan JSON** secara rutin agar catatan tugas dan reward Anda tersimpan aman di memori HP Android atau Google Drive.

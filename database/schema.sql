-- =====================================================================
-- VBOOST AI ASSISTANT — Skema Database Relasional (Tahap 1 & Cloud Ready)
-- Kompatibel dengan PostgreSQL / Supabase (mudah diadaptasi ke SQLite)
--
-- PRINSIP KEAMANAN:
-- - Tidak ada kolom password media sosial, OTP, cookie, atau token login.
-- - Status 'completed' wajib melewati verifikasi bukti pada tabel task_proofs.
-- - Semua nominal reward memakai DECIMAL agar bebas kesalahan pembulatan.
-- =====================================================================

-- 1. Daftar platform media sosial resmi yang didukung
CREATE TABLE IF NOT EXISTS platforms (
    id              VARCHAR(32) PRIMARY KEY, -- 'youtube' | 'instagram' | 'tiktok' | 'threads'
    name            VARCHAR(64) NOT NULL,
    official_domain VARCHAR(128) NOT NULL,
    brand_color     VARCHAR(16) NOT NULL,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed platform resmi
INSERT INTO platforms (id, name, official_domain, brand_color) VALUES
    ('youtube',   'YouTube',   'youtube.com',   '#DC2626'),
    ('instagram', 'Instagram', 'instagram.com', '#DB2777'),
    ('tiktok',    'TikTok',    'tiktok.com',    '#111827'),
    ('threads',   'Threads',   'threads.net',   '#18181B')
ON CONFLICT (id) DO NOTHING;

-- 2. Pengaturan aplikasi (bukan kredensial akun media sosial!)
CREATE TABLE IF NOT EXISTS app_settings (
    id                  SERIAL PRIMARY KEY,
    reward_unit         VARCHAR(16) NOT NULL DEFAULT 'Poin',  -- 'Poin' | 'Rp' | 'Coin'
    default_like_reward NUMERIC(12, 2) NOT NULL DEFAULT 100.00,
    default_follow_reward NUMERIC(12, 2) NOT NULL DEFAULT 250.00,
    require_proof       BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabel utama tugas VBoost
CREATE TABLE IF NOT EXISTS tasks (
    id                  UUID PRIMARY KEY,
    platform_id         VARCHAR(32) NOT NULL REFERENCES platforms(id),
    action_type         VARCHAR(16) NOT NULL CHECK (action_type IN ('like', 'follow')),
    content_type        VARCHAR(32) NOT NULL DEFAULT 'post', -- 'video' | 'shorts' | 'channel' | 'reel' | 'post' | 'profile' | 'thread'
    raw_url             TEXT NOT NULL,
    normalized_url      TEXT NOT NULL,
    target_identifier   VARCHAR(160),                        -- Contoh: @username atau ID video
    title               VARCHAR(200) NOT NULL,
    notes               TEXT DEFAULT '',
    status              VARCHAR(20) NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'in_progress', 'completed')),
    estimated_reward    NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (estimated_reward >= 0),
    actual_reward       NUMERIC(12, 2) DEFAULT NULL CHECK (actual_reward IS NULL OR actual_reward >= 0),
    user_confirmed_open BOOLEAN NOT NULL DEFAULT FALSE,      -- Konfirmasi pengguna sebelum membuka tautan
    user_confirmed_done BOOLEAN NOT NULL DEFAULT FALSE,      -- Konfirmasi manual telah melakukan Like/Follow
    is_sample           BOOLEAN NOT NULL DEFAULT FALSE,      -- Penanda data contoh agar mudah dihapus
    started_at          TIMESTAMPTZ DEFAULT NULL,
    completed_at        TIMESTAMPTZ DEFAULT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tasks_normalized_action UNIQUE (normalized_url, action_type)
);

-- 4. Bukti verifikasi tugas (Wajib ada sebelum klaim Completed!)
CREATE TABLE IF NOT EXISTS task_proofs (
    id              UUID PRIMARY KEY,
    task_id         UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    proof_type      VARCHAR(24) NOT NULL CHECK (proof_type IN ('note', 'url', 'screenshot')),
    proof_reference TEXT NOT NULL,           -- Deskripsi bukti / URL aman / nama & ringkasan file bukti
    proof_mime      VARCHAR(64) DEFAULT NULL,
    proof_size_kb   NUMERIC(10, 2) DEFAULT NULL,
    verified_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Catatan reward per tugas (Ledger agar statistik akurat)
CREATE TABLE IF NOT EXISTS reward_entries (
    id              UUID PRIMARY KEY,
    task_id         UUID NOT NULL UNIQUE REFERENCES tasks(id) ON DELETE CASCADE,
    platform_id     VARCHAR(32) NOT NULL REFERENCES platforms(id),
    action_type     VARCHAR(16) NOT NULL CHECK (action_type IN ('like', 'follow')),
    amount          NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    reward_unit     VARCHAR(16) NOT NULL DEFAULT 'Poin',
    recorded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Riwayat perubahan & log aktivitas tugas (Audit Trail)
CREATE TABLE IF NOT EXISTS task_history (
    id              UUID PRIMARY KEY,
    task_id         UUID REFERENCES tasks(id) ON DELETE SET NULL,
    task_title      VARCHAR(200) NOT NULL,
    platform_id     VARCHAR(32) NOT NULL REFERENCES platforms(id),
    event_type      VARCHAR(32) NOT NULL CHECK (
                        event_type IN ('created', 'started', 'completed', 'reopened', 'edited', 'deleted', 'backup_imported')
                    ),
    from_status     VARCHAR(20) DEFAULT NULL,
    to_status       VARCHAR(20) DEFAULT NULL,
    reward_delta    NUMERIC(12, 2) DEFAULT NULL,
    summary         TEXT NOT NULL,
    occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indeks untuk pencarian & filter cepat di Dashboard
CREATE INDEX IF NOT EXISTS idx_tasks_platform_status ON tasks (platform_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_created_at      ON tasks (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_completed_at    ON tasks (completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_reward_recorded_at    ON reward_entries (recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_history_occurred_at   ON task_history (occurred_at DESC);

-- View ringkasan statistik per platform (memudahkan laporan dashboard)
CREATE OR REPLACE VIEW vw_platform_stats AS
SELECT
    p.id AS platform_id,
    p.name AS platform_name,
    COUNT(t.id) AS total_tasks,
    COUNT(t.id) FILTER (WHERE t.status = 'pending') AS pending_tasks,
    COUNT(t.id) FILTER (WHERE t.status = 'in_progress') AS in_progress_tasks,
    COUNT(t.id) FILTER (WHERE t.status = 'completed') AS completed_tasks,
    COALESCE(SUM(t.estimated_reward), 0) AS total_estimated_reward,
    COALESCE(SUM(r.amount), 0) AS total_earned_reward
FROM platforms p
LEFT JOIN tasks t ON t.platform_id = p.id
LEFT JOIN reward_entries r ON r.task_id = t.id
GROUP BY p.id, p.name
ORDER BY p.name;

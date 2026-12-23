/**
 * VBOOST AI ASSISTANT — Komponen Render Antarmuka (UI)
 * Semua input pengguna selalu di-escape via escapeHtml() demi keamanan XSS.
 */

import {
  PLATFORMS,
  PLATFORM_LIST,
  STATUS_META,
  ACTION_META,
  CONTENT_LABELS,
  REWARD_UNITS,
  ICONS,
  escapeHtml,
  formatReward,
  formatDateTime,
  formatRelativeTime,
  isSafeImageDataUrl
} from './config.js';
import {
  TASK_MANAGER_ENGINE_INFO,
  TASK_MANAGER_EXAMPLES,
  buildTaskManagerPlan
} from './taskManager.js';
import {
  VBOOST_ACTIONS,
  VBOOST_HISTORY_URL,
  VBOOST_PLATFORM_LIST,
  VBOOST_PLATFORMS,
  VBOOST_PROOF_TYPES,
  VBOOST_STATUSES,
  buildVBoostChecklist,
  filterVBoostWorkSessions,
  formatUsd,
  hasRequiredProof,
  summarizeVBoostWork
} from './vboostWork.js';

function formatRewardBreakdown(totals, preferredUnit) {
  const safeTotals = totals && typeof totals === 'object' ? totals : {};
  const entries = REWARD_UNITS
    .map((unit) => [unit, Number(safeTotals[unit]) || 0])
    .filter(([, amount]) => amount !== 0);
  if (entries.length === 0) return formatReward(0, preferredUnit);
  return entries.map(([unit, amount]) => formatReward(amount, unit)).join(' · ');
}

function taskRewardUnit(task, fallbackUnit) {
  return REWARD_UNITS.includes(task?.rewardUnit) ? task.rewardUnit : fallbackUnit;
}

function platformBadge(platformId) {
  const pf = PLATFORMS[platformId];
  if (!pf) return `<span class="badge badge-neutral">Tidak dikenal</span>`;
  return `<span class="pf-icon ${pf.iconClass}" title="${escapeHtml(pf.name)}">${ICONS[pf.id]}</span>`;
}

function statusBadge(status) {
  const meta = STATUS_META[status] || STATUS_META.pending;
  return `<span class="badge ${meta.badgeClass}"><span class="badge-dot"></span>${escapeHtml(meta.label)}</span>`;
}

function actionBadge(actionType) {
  const meta = ACTION_META[actionType] || ACTION_META.like;
  return `<span class="badge ${meta.badgeClass}">${escapeHtml(meta.label)}</span>`;
}

function shortDisplayUrl(url) {
  try {
    const parsed = new URL(url);
    const full = parsed.hostname.replace(/^www\./, '') + parsed.pathname + parsed.search;
    return full.length > 52 ? full.slice(0, 50) + '…' : full;
  } catch {
    return url;
  }
}

export function renderSampleBanner(hasSample) {
  if (!hasSample) return '';
  return `
    <div class="sample-banner" role="region" aria-label="Pemberitahuan data contoh">
      <div class="sample-banner-text">
        ${ICONS.info}
        <div>
          <strong>Mode Data Contoh Aktif:</strong> Saat ini ditampilkan contoh tugas agar Anda mudah mempelajari alur dashboard.
        </div>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" data-action="prompt-clear-sample">
        Hapus Data Contoh
      </button>
    </div>
  `;
}

/**
 * Kartu tugas tunggal dengan tombol aksi aman sesuai status.
 */
export function renderTaskCard(task, unit) {
  const rewardUnit = taskRewardUnit(task, unit);
  const pf = PLATFORMS[task.platformId];
  const contentLabel = CONTENT_LABELS[task.contentType] || 'Konten';
  const rewardVal = task.status === 'completed' && task.actualReward !== null
    ? task.actualReward
    : task.estimatedReward;
  const rewardLabel = task.status === 'completed' ? 'Reward diterima' : 'Estimasi reward';

  let primaryBtn = '';
  if (task.status === 'pending') {
    primaryBtn = `
      <button type="button" class="btn btn-primary btn-sm btn-main" data-action="open-start-modal" data-task-id="${escapeHtml(task.id)}">
        ${ICONS.external}
        <span>Buka &amp; Kerjakan</span>
      </button>
    `;
  } else if (task.status === 'in_progress') {
    primaryBtn = `
      <button type="button" class="btn btn-success btn-sm btn-main" data-action="open-verify-modal" data-task-id="${escapeHtml(task.id)}">
        ${ICONS.checkCircle}
        <span>Verifikasi &amp; Selesaikan</span>
      </button>
      <button type="button" class="btn btn-secondary btn-sm" data-action="open-start-modal" data-task-id="${escapeHtml(task.id)}" title="Buka ulang tautan resmi">
        ${ICONS.external}
        <span>Buka Lagi</span>
      </button>
    `;
  } else {
    primaryBtn = `
      <button type="button" class="btn btn-soft btn-sm btn-main" data-action="open-proof-modal" data-task-id="${escapeHtml(task.id)}">
        ${ICONS.shield}
        <span>Lihat Bukti</span>
      </button>
      <button type="button" class="btn btn-secondary btn-sm" data-action="reopen-task" data-task-id="${escapeHtml(task.id)}">
        ${ICONS.refresh}
        <span>Buka Ulang</span>
      </button>
    `;
  }

  const proofHtml = task.status === 'completed' && task.proof
    ? `
      <div class="task-proof-box">
        ${isSafeImageDataUrl(task.proof.previewDataUrl)
          ? `<img src="${escapeHtml(task.proof.previewDataUrl)}" alt="Pratinjau bukti tugas" class="task-proof-thumb" />`
          : ICONS.checkCircle}
        <div>
          <strong>Terverifikasi manual</strong> (${escapeHtml(task.proof.type === 'url' ? 'Tautan Bukti' : task.proof.type === 'screenshot' ? 'Screenshot' : 'Catatan')})<br />
          <span>${escapeHtml(task.proof.reference)}</span>
        </div>
      </div>
    `
    : '';

  return `
    <article class="task-card" data-task-card="${escapeHtml(task.id)}">
      <div class="task-top">
        ${platformBadge(task.platformId)}
        <div class="task-main">
          <div class="task-badges">
            ${statusBadge(task.status)}
            ${actionBadge(task.actionType)}
            <span class="badge badge-neutral">${escapeHtml(pf ? pf.name : task.platformId)} · ${escapeHtml(contentLabel)}</span>
            ${task.isSample ? `<span class="badge badge-sample">Contoh</span>` : ''}
          </div>
          <h3 class="task-title">${escapeHtml(task.title)}</h3>
          <p class="task-url mono" title="${escapeHtml(task.normalizedUrl)}">${escapeHtml(shortDisplayUrl(task.normalizedUrl))}</p>
        </div>
        <div class="task-reward-box">
          <div class="task-reward-val">${escapeHtml(formatReward(rewardVal, rewardUnit))}</div>
          <div class="task-reward-sub">${escapeHtml(rewardLabel)}</div>
        </div>
      </div>

      ${task.notes ? `<p class="card-desc">${escapeHtml(task.notes)}</p>` : ''}

      ${proofHtml}

      <div class="task-meta-line">
        <span>Target: <strong class="mono">${escapeHtml(task.targetIdentifier || '—')}</strong></span>
        <span>${task.status === 'completed'
          ? `Selesai ${escapeHtml(formatRelativeTime(task.completedAt))}`
          : task.status === 'in_progress'
            ? `Dimulai ${escapeHtml(formatRelativeTime(task.startedAt))}`
            : `Ditambahkan ${escapeHtml(formatRelativeTime(task.createdAt))}`
        }</span>
      </div>

      <div class="task-actions">
        ${primaryBtn}
        <button type="button" class="icon-btn" data-action="copy-url" data-url="${escapeHtml(task.normalizedUrl)}" title="Salin tautan bersih" aria-label="Salin tautan">
          ${ICONS.copy}
        </button>
        <button type="button" class="icon-btn" data-action="open-edit-modal" data-task-id="${escapeHtml(task.id)}" title="Edit tugas" aria-label="Edit tugas">
          ${ICONS.edit}
        </button>
        <button type="button" class="icon-btn" data-action="open-delete-modal" data-task-id="${escapeHtml(task.id)}" title="Hapus tugas" aria-label="Hapus tugas">
          ${ICONS.trash}
        </button>
      </div>
    </article>
  `;
}

/**
 * Grafik Donat SVG untuk distribusi status tugas.
 */
function renderStatusDonut(stats) {
  const total = stats.total;
  const segments = [
    { label: 'Completed (Selesai)', value: stats.completed, color: '#059669' },
    { label: 'In Progress (Dikerjakan)', value: stats.inProgress, color: '#2563EB' },
    { label: 'Pending (Menunggu)', value: stats.pending, color: '#D97706' }
  ];

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const circles = total === 0
    ? `<circle cx="80" cy="80" r="${radius}" fill="none" stroke="#E2E8F0" stroke-width="18"></circle>`
    : segments
        .filter((s) => s.value > 0)
        .map((s) => {
          const dash = (s.value / total) * circumference;
          const node = `<circle cx="80" cy="80" r="${radius}" fill="none" stroke="${s.color}" stroke-width="18" stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 80 80)" stroke-linecap="butt"></circle>`;
          offset += dash;
          return node;
        })
        .join('');

  return `
    <div class="donut-layout">
      <svg viewBox="0 0 160 160" class="donut-svg" role="img" aria-label="Diagram distribusi status tugas">
        <circle cx="80" cy="80" r="${radius}" fill="none" stroke="#EEF2F6" stroke-width="18"></circle>
        ${circles}
        <text x="80" y="76" text-anchor="middle" font-size="26" font-weight="800" fill="#0F172A">${stats.completionRate}%</text>
        <text x="80" y="96" text-anchor="middle" font-size="11.5" font-weight="600" fill="#64748B">Terverifikasi</text>
      </svg>
      <div class="legend-list">
        ${segments.map((s) => `
          <div class="legend-row">
            <span class="legend-id"><span class="legend-swatch" style="background:${s.color}"></span>${escapeHtml(s.label)}</span>
            <span class="legend-val">${s.value}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

/**
 * Grafik Batang SVG Tren 7 Hari Terakhir.
 */
function render7DayTrendChart(days, unit) {
  const maxCount = Math.max(1, ...days.map((d) => d.completedCount));
  const width = 560;
  const height = 190;
  const barW = 42;
  const gap = (width - 60 - barW * 7) / 6;

  const bars = days.map((d, i) => {
    const x = 30 + i * (barW + gap);
    const barH = d.completedCount > 0 ? Math.max(10, Math.round((d.completedCount / maxCount) * 108)) : 4;
    const y = 138 - barH;
    const fill = d.completedCount > 0 ? '#0E5A6D' : '#E2E8F0';
    return `
      <g>
        <title>${escapeHtml(d.dateLabel)}: ${d.completedCount} tugas (${escapeHtml(formatRewardBreakdown(d.rewardByUnit, unit))})</title>
        <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="8" fill="${fill}"></rect>
        ${d.completedCount > 0 ? `<text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" font-size="12" font-weight="700" fill="#0F172A">${d.completedCount}</text>` : ''}
        <text x="${x + barW / 2}" y="160" text-anchor="middle" font-size="11.5" font-weight="600" fill="#475569">${escapeHtml(d.label)}</text>
        <text x="${x + barW / 2}" y="176" text-anchor="middle" font-size="10" fill="#94A3B8">${escapeHtml(d.dateLabel)}</text>
      </g>
    `;
  }).join('');

  return `
    <div class="chart-wrap">
      <svg viewBox="0 0 ${width} ${height}" class="trend-svg" role="img" aria-label="Grafik tugas selesai 7 hari terakhir">
        <line x1="20" y1="138" x2="${width - 20}" y2="138" stroke="#E2E8F0" stroke-width="1.5"></line>
        ${bars}
      </svg>
    </div>
  `;
}

/**
 * 1. DASHBOARD UTAMA
 */
export function renderDashboardView({ tasks, rewardEntries = null, stats, settings, hasSample }) {
  const unit = settings.rewardUnit;
  const assistantPlan = buildTaskManagerPlan({
    tasks,
    rewardEntries,
    settings,
    filters: { statuses: ['pending', 'in_progress'] },
    strategy: 'balanced',
    limit: 4
  });
  const activeTasks = assistantPlan.queue.map((item) => item.task);

  return `
    <div class="view-panel">
      ${renderSampleBanner(hasSample)}

      <div class="page-header">
        <div>
          <h1 class="page-title">Dashboard Utama</h1>
          <p class="page-subtitle">Ringkasan tugas Like &amp; Follow manual lintas 4 platform resmi.</p>
        </div>
        <div class="page-header-actions">
          <button type="button" class="btn btn-primary" data-nav="vboost-work">
            ${ICONS.checkCircle}
            <span>Kerja VBoost</span>
          </button>
          <button type="button" class="btn btn-secondary" data-nav="assistant">
            ${ICONS.tasks}
            <span>AI Task Manager</span>
          </button>
          <button type="button" class="btn btn-secondary" data-nav="add">
            ${ICONS.plus}
            <span>Tambah Tautan Tugas</span>
          </button>
        </div>
      </div>

      <section class="kpi-grid" aria-label="Ringkasan statistik utama">
        <div class="kpi-card kpi-card-accent">
          <div class="kpi-label"><span>Total Reward Tercatat</span>${ICONS.award}</div>
          <div class="kpi-value">${escapeHtml(formatRewardBreakdown(stats.earnedByUnit, unit))}</div>
          <div class="kpi-meta">Potensi belum selesai: ${escapeHtml(formatRewardBreakdown(stats.potentialByUnit, unit))}</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-label"><span>Total Tugas</span>${ICONS.tasks}</div>
          <div class="kpi-value">${stats.total}</div>
          <div class="kpi-meta">${stats.likeCount} Like · ${stats.followCount} Follow</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-label"><span>Aktif (Pending &amp; Proses)</span>${ICONS.clock}</div>
          <div class="kpi-value">${stats.pending + stats.inProgress}</div>
          <div class="kpi-meta">${stats.pending} Pending · ${stats.inProgress} In Progress</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-label"><span>Selesai Terverifikasi</span>${ICONS.checkCircle}</div>
          <div class="kpi-value">${stats.completed}</div>
          <div class="kpi-meta">${stats.completionRate}% dari total tugas</div>
        </div>
      </section>

      <div class="grid-asymmetric">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Tugas Prioritas Berikutnya</h2>
              <p class="card-desc">Antrean lokal berbasis aturan. Kerjakan satu per satu secara manual dengan konfirmasi aman.</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-nav="tasks">Lihat semua</button>
          </div>

          ${activeTasks.length > 0
            ? `<div class="task-list">${activeTasks.map((t) => renderTaskCard(t, unit)).join('')}</div>`
            : `
              <div class="empty-state">
                <div class="empty-icon">${ICONS.checkCircle}</div>
                <h3 class="empty-title">Semua tugas sudah selesai</h3>
                <p class="empty-desc">Tambahkan tautan tugas baru dari YouTube, Instagram, TikTok, atau Threads.</p>
                <button type="button" class="btn btn-primary btn-sm" data-nav="add">${ICONS.plus}<span>Tambah Tautan</span></button>
              </div>
            `}
        </section>

        <div style="display:flex; flex-direction:column; gap:16px;">
          <section class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Ringkasan per Platform</h2>
                <p class="card-desc">Ketuk platform untuk membuka daftar tugasnya.</p>
              </div>
            </div>
            <div class="platform-summary-list">
              ${stats.byPlatform.map((pf) => {
                const pct = pf.total > 0 ? Math.round((pf.completed / pf.total) * 100) : 0;
                return `
                  <button type="button" class="platform-summary-row" data-action="filter-platform-nav" data-platform="${escapeHtml(pf.platformId)}">
                    <div class="platform-row-top">
                      <div class="platform-row-id">
                        ${platformBadge(pf.platformId)}
                        <div>
                          <div class="platform-row-name">${escapeHtml(pf.name)}</div>
                          <div class="platform-row-meta">${pf.completed}/${pf.total} selesai · ${pf.pending + pf.inProgress} aktif</div>
                        </div>
                      </div>
                      <span class="platform-row-reward">${escapeHtml(formatRewardBreakdown(pf.earnedByUnit, unit))}</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill" style="width:${pct}%; background:${pf.color};"></div>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          </section>

          <section class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Status Tugas</h2>
                <p class="card-desc">Proporsi tugas terverifikasi bukti valid.</p>
              </div>
            </div>
            ${renderStatusDonut(stats)}
          </section>

          <section class="card assistant-dashboard-card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Mode Kerja VBoost</h2>
                <p class="card-desc">Pendamping manual cabinet: antrean, checklist, bukti lokal, dan status Paid/Rejected.</p>
              </div>
            </div>
            <p class="card-desc">
              Aplikasi tidak terhubung langsung ke akun VBoost. Anda tetap menekan Start/Visit dan mengirim bukti sendiri di cabinet.
            </p>
            <button type="button" class="btn btn-primary btn-sm" data-nav="vboost-work">
              ${ICONS.checkCircle}
              <span>Buka Kerja VBoost</span>
            </button>
          </section>

          <section class="card assistant-dashboard-card">
            <div class="card-header">
              <div>
                <h2 class="card-title">AI Task Manager Lokal</h2>
                <p class="card-desc">Susun antrean dan rekomendasi dari instruksi bahasa Indonesia.</p>
              </div>
            </div>
            <p class="card-desc">
              Mode saat ini berbasis aturan di perangkat ini, bukan model AI/API eksternal.
              ${assistantPlan.recommendations[0] ? escapeHtml(assistantPlan.recommendations[0]) : ''}
            </p>
            <button type="button" class="btn btn-soft btn-sm" data-nav="assistant">
              ${ICONS.tasks}
              <span>Buka Task Manager</span>
            </button>
          </section>

          <div class="safety-strip">
            ${ICONS.shield}
            <div>
              <strong>Mode Asisten Aman:</strong> Tidak ada auto-like/follow, tanpa bot, dan tidak pernah meminta password atau OTP akun media sosial Anda.
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * 2. DAFTAR TUGAS (Filter Platform, Status, Aksi, Pencarian)
 */
export function renderTasksView({ tasks, filters, settings, hasSample }) {
  const unit = settings.rewardUnit;

  const platformCounts = { all: tasks.length };
  for (const pf of PLATFORM_LIST) {
    platformCounts[pf.id] = tasks.filter((t) => t.platformId === pf.id).length;
  }

  const query = (filters.search || '').trim().toLowerCase();
  const filtered = tasks.filter((t) => {
    if (filters.platform !== 'all' && t.platformId !== filters.platform) return false;
    if (filters.status !== 'all' && t.status !== filters.status) return false;
    if (filters.action !== 'all' && t.actionType !== filters.action) return false;
    if (query) {
      const hay = `${t.title} ${t.normalizedUrl} ${t.targetIdentifier} ${t.notes}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (filters.sort === 'reward_desc') return (b.actualReward ?? b.estimatedReward) - (a.actualReward ?? a.estimatedReward);
    if (filters.sort === 'oldest') return new Date(a.createdAt) - new Date(b.createdAt);
    return new Date(b.createdAt) - new Date(a.createdAt);
  });

  return `
    <div class="view-panel">
      ${renderSampleBanner(hasSample)}

      <div class="page-header">
        <div>
          <h1 class="page-title">Daftar Tugas</h1>
          <p class="page-subtitle">Menampilkan ${sorted.length} dari ${tasks.length} tugas tersimpan.</p>
        </div>
        <div class="page-header-actions">
          <button type="button" class="btn btn-primary" data-nav="add">
            ${ICONS.plus}
            <span>Tambah Tautan</span>
          </button>
        </div>
      </div>

      <section class="filter-toolbar" aria-label="Filter daftar tugas">
        <div class="platform-pills" role="tablist" aria-label="Filter platform">
          <button type="button" class="pill-btn ${filters.platform === 'all' ? 'active' : ''}" data-filter-platform="all">
            Semua <span class="pill-count">${platformCounts.all}</span>
          </button>
          ${PLATFORM_LIST.map((pf) => `
            <button type="button" class="pill-btn ${filters.platform === pf.id ? 'active' : ''}" data-filter-platform="${escapeHtml(pf.id)}">
              ${ICONS[pf.id]}
              ${escapeHtml(pf.name)}
              <span class="pill-count">${platformCounts[pf.id] || 0}</span>
            </button>
          `).join('')}
        </div>

        <div class="filter-controls-row">
          <div class="search-box">
            ${ICONS.search}
            <input
              type="search"
              id="task-search-input"
              class="input"
              placeholder="Cari judul, @akun, atau tautan..."
              value="${escapeHtml(filters.search)}"
            />
          </div>

          <select id="task-status-filter" class="select" aria-label="Filter status">
            <option value="all" ${filters.status === 'all' ? 'selected' : ''}>Semua Status</option>
            <option value="pending" ${filters.status === 'pending' ? 'selected' : ''}>Pending (Menunggu)</option>
            <option value="in_progress" ${filters.status === 'in_progress' ? 'selected' : ''}>In Progress (Dikerjakan)</option>
            <option value="completed" ${filters.status === 'completed' ? 'selected' : ''}>Completed (Selesai)</option>
          </select>

          <select id="task-action-filter" class="select" aria-label="Filter jenis tindakan">
            <option value="all" ${filters.action === 'all' ? 'selected' : ''}>Like &amp; Follow</option>
            <option value="like" ${filters.action === 'like' ? 'selected' : ''}>Khusus Like</option>
            <option value="follow" ${filters.action === 'follow' ? 'selected' : ''}>Khusus Follow</option>
          </select>
        </div>
      </section>

      ${sorted.length > 0
        ? `<div class="task-list">${sorted.map((t) => renderTaskCard(t, unit)).join('')}</div>`
        : `
          <div class="card">
            <div class="empty-state">
              <div class="empty-icon">${ICONS.search}</div>
              <h3 class="empty-title">Tidak ada tugas yang cocok</h3>
              <p class="empty-desc">Coba ubah filter platform/status atau tambahkan tautan tugas baru.</p>
              <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center;">
                <button type="button" class="btn btn-secondary btn-sm" data-action="reset-filters">Reset Filter</button>
                <button type="button" class="btn btn-primary btn-sm" data-nav="add">${ICONS.plus}<span>Tambah Tautan</span></button>
              </div>
            </div>
          </div>
        `}
    </div>
  `;
}

/**
 * 3. PEMBACA & PENGELOMPOK TAUTAN TUGAS
 */
export function renderAddView({ parserDraft, parsedResults, settings }) {
  const unit = settings.rewardUnit;
  const validCount = parsedResults.filter((r) => r.valid && !r.isDuplicate).length;
  const dupCount = parsedResults.filter((r) => r.valid && r.isDuplicate).length;
  const invalidCount = parsedResults.filter((r) => !r.valid).length;

  return `
    <div class="view-panel">
      <div class="page-header">
        <div>
          <h1 class="page-title">Baca &amp; Kelompokkan Tautan</h1>
          <p class="page-subtitle">Tempel satu atau banyak tautan tugas — sistem otomatis mendeteksi platform, jenis konten, dan duplikat.</p>
        </div>
      </div>

      <section class="card">
        <div class="form-field">
          <label for="bulk-url-input" class="form-label">Tautan Tugas VBoost</label>
          <textarea
            id="bulk-url-input"
            class="textarea mono"
            placeholder="Tempel 1 atau banyak tautan di sini (mis. langsung dari WhatsApp/Telegram):&#10;https://www.youtube.com/watch?v=...&#10;https://www.instagram.com/reel/...&#10;https://www.tiktok.com/@username&#10;https://www.threads.net/@username"
          >${escapeHtml(parserDraft)}</textarea>
          <span class="form-hint">Mendukung <strong>YouTube</strong>, <strong>Instagram</strong>, <strong>TikTok</strong>, dan <strong>Threads</strong>. Parameter pelacak otomatis dibersihkan. Tidak melakukan Like/Follow otomatis.</span>
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:10px; margin-top:14px;">
          <button type="button" class="btn btn-primary" id="btn-analyze-links" data-action="analyze-links">
            ${ICONS.link}
            <span>Analisis Tautan</span>
          </button>
          <button type="button" class="btn btn-secondary" data-action="fill-demo-links">
            Isi Contoh Tautan
          </button>
          ${parserDraft || parsedResults.length > 0
            ? `<button type="button" class="btn btn-ghost" data-action="clear-parser">Bersihkan</button>`
            : ''}
        </div>
      </section>

      ${parsedResults.length > 0 ? `
        <section class="card section-gap">
          <div class="card-header" style="flex-wrap:wrap;">
            <div>
              <h2 class="card-title">Hasil Pengelompokan (${parsedResults.length} tautan)</h2>
              <p class="card-desc">
                <strong>${validCount}</strong> siap disimpan
                ${dupCount > 0 ? ` · <strong>${dupCount}</strong> duplikat dilewati` : ''}
                ${invalidCount > 0 ? ` · <strong>${invalidCount}</strong> tidak didukung` : ''}
              </p>
            </div>
            ${validCount > 0 ? `
              <button type="button" class="btn btn-success btn-sm" id="btn-save-parsed" data-action="save-parsed-tasks">
                ${ICONS.check}
                <span>Simpan ${validCount} Tugas (Pending)</span>
              </button>
            ` : ''}
          </div>

          <div class="parsed-list">
            ${parsedResults.map((item, idx) => {
              if (!item.valid) {
                return `
                  <div class="parsed-item is-invalid">
                    <div class="parsed-header">
                      <div>
                        <span class="badge badge-pending" style="background:#FEE2E2;color:#991B1B;">Tidak Valid</span>
                        <p class="mono" style="font-size:12px; margin-top:6px; word-break:break-all;">${escapeHtml(item.rawUrl)}</p>
                      </div>
                    </div>
                    <p style="font-size:12.5px; color:#991B1B; font-weight:600;">${escapeHtml(item.error)}</p>
                  </div>
                `;
              }

              const pf = PLATFORMS[item.platformId];
              return `
                <div class="parsed-item ${item.isDuplicate ? 'is-duplicate' : ''}">
                  <div class="parsed-header">
                    <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                      ${platformBadge(item.platformId)}
                      <div style="min-width:0;">
                        <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
                          <strong style="font-size:13.5px;">${escapeHtml(pf.name)}</strong>
                          <span class="badge badge-neutral">${escapeHtml(item.contentLabel)}</span>
                          ${item.isDuplicate ? `<span class="badge badge-sample">${escapeHtml(item.duplicateReason || 'Sudah ada')}</span>` : `<span class="badge badge-completed">Siap Disimpan</span>`}
                        </div>
                        <p class="mono" style="font-size:11.5px; color:var(--ink-muted); margin-top:2px; word-break:break-all;">${escapeHtml(item.normalizedUrl)}</p>
                      </div>
                    </div>
                    <button type="button" class="icon-btn" data-action="remove-parsed" data-index="${idx}" aria-label="Hapus item dari pratinjau" title="Hapus">
                      ${ICONS.close}
                    </button>
                  </div>

                  ${!item.isDuplicate ? `
                    <div class="parsed-grid">
                      <div class="form-field">
                        <label class="form-label" for="parsed-title-${idx}">Judul Tugas</label>
                        <input type="text" id="parsed-title-${idx}" class="input" data-parsed-field="title" data-index="${idx}" value="${escapeHtml(item.title)}" />
                      </div>
                      <div class="form-field">
                        <label class="form-label" for="parsed-action-${idx}">Tindakan</label>
                        <select id="parsed-action-${idx}" class="select" data-parsed-field="actionType" data-index="${idx}">
                          <option value="like" ${item.actionType === 'like' ? 'selected' : ''}>Like</option>
                          <option value="follow" ${item.actionType === 'follow' ? 'selected' : ''}>Follow</option>
                        </select>
                      </div>
                      <div class="form-field">
                        <label class="form-label" for="parsed-reward-${idx}">Estimasi (${escapeHtml(unit)})</label>
                        <input type="number" min="0" step="1" id="parsed-reward-${idx}" class="input num" data-parsed-field="estimatedReward" data-index="${idx}" value="${escapeHtml(item.estimatedReward)}" />
                      </div>
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </section>
      ` : ''}
    </div>
  `;
}

/**
 * 2B. AI TASK MANAGER LOKAL BERBASIS ATURAN
 */
export function renderAssistantView({
  tasks,
  rewardEntries = null,
  settings,
  hasSample,
  assistantDraft = '',
  assistantAnalysis = null
}) {
  const unit = settings.rewardUnit;
  const analysis = assistantAnalysis || {
    instruction: '',
    intent: 'queue',
    understood: ['Strategi: Seimbang: selesaikan yang sedang berjalan, kelompokkan platform, lalu tugas terlama'],
    warnings: [],
    requiresConfirmation: false,
    proposedAction: null,
    plan: buildTaskManagerPlan({
      tasks,
      rewardEntries,
      settings,
      filters: { statuses: ['pending', 'in_progress'] },
      strategy: 'balanced'
    })
  };
  const { plan } = analysis;
  const proposedItems = analysis.proposedAction?.items || [];
  const parsedResults = analysis.proposedAction?.parsedResults || [];
  const duplicateCount = parsedResults.filter((item) => item.valid && item.isDuplicate).length;
  const invalidCount = parsedResults.filter((item) => !item.valid).length;

  return `
    <div class="view-panel">
      ${renderSampleBanner(hasSample)}

      <div class="page-header">
        <div>
          <h1 class="page-title">AI Task Manager</h1>
          <p class="page-subtitle">Kelompokkan tugas, susun antrean, dan dapatkan rekomendasi urutan pengerjaan manual.</p>
        </div>
        <div class="page-header-actions">
          <button type="button" class="btn btn-primary" data-nav="add">
            ${ICONS.plus}
            <span>Tambah Tautan</span>
          </button>
        </div>
      </div>

      <div class="safety-strip assistant-mode-strip">
        ${ICONS.shield}
        <div>
          <strong>${escapeHtml(TASK_MANAGER_ENGINE_INFO.label)}:</strong>
          Belum ada model AI atau API AI yang terhubung. Instruksi diproses lokal dengan aturan bahasa Indonesia,
          tanpa mengirim data ke layanan eksternal dan tanpa melakukan Like/Follow otomatis.
        </div>
      </div>

      <section class="card section-gap">
        <div class="card-header">
          <div>
            <h2 class="card-title">Instruksi Bahasa Indonesia</h2>
            <p class="card-desc">Sebut platform, status, Like/Follow, strategi urutan, atau tempel tautan tugas baru.</p>
          </div>
        </div>
        <div class="form-field">
          <label for="assistant-instruction" class="form-label">Apa yang ingin Anda susun?</label>
          <textarea
            id="assistant-instruction"
            class="textarea"
            maxlength="5000"
            placeholder="Contoh: Buat antrean tugas YouTube dan Instagram yang belum selesai, dahulukan reward terbesar."
          >${escapeHtml(assistantDraft)}</textarea>
          <span class="form-hint">Perubahan penting, seperti menyimpan tugas baru, selalu meminta konfirmasi Anda terlebih dahulu.</span>
        </div>
        <div class="assistant-example-list" aria-label="Contoh instruksi">
          ${TASK_MANAGER_EXAMPLES.map((example, index) => `
            <button type="button" class="pill-btn" data-action="assistant-example" data-index="${index}">
              ${escapeHtml(example)}
            </button>
          `).join('')}
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:10px; margin-top:14px;">
          <button type="button" class="btn btn-primary" data-action="analyze-assistant">
            ${ICONS.tasks}
            <span>Analisis &amp; Susun Antrean</span>
          </button>
          ${assistantDraft ? `<button type="button" class="btn btn-ghost" data-action="clear-assistant">Bersihkan Instruksi</button>` : ''}
        </div>
      </section>

      ${analysis.instruction ? `
        <section class="card section-gap">
          <div class="card-header">
            <div>
              <h2 class="card-title">Hasil Pemahaman Instruksi</h2>
              <p class="card-desc">${escapeHtml(analysis.instruction)}</p>
            </div>
          </div>
          <div class="assistant-understood-list">
            ${analysis.understood.map((item) => `<span class="badge badge-neutral">${escapeHtml(item)}</span>`).join('')}
          </div>
          ${analysis.warnings.length > 0 ? `
            <div class="assistant-warning-list">
              ${analysis.warnings.map((warning) => `<div class="form-error" role="alert">${escapeHtml(warning)}</div>`).join('')}
            </div>
          ` : ''}
          ${analysis.proposedAction ? `
            <div class="assistant-proposal">
              <h3 class="card-title">Usulan Tugas Baru (${proposedItems.length})</h3>
              <p class="card-desc">
                ${duplicateCount} duplikat dan ${invalidCount} tautan tidak valid tidak akan disimpan.
                Tugas baru hanya menjadi Pending setelah Anda meninjau dan mengonfirmasi.
              </p>
              ${proposedItems.length > 0 ? `
                <div class="assistant-proposal-list">
                  ${proposedItems.map((item) => `
                    <div class="assistant-proposal-item">
                      ${platformBadge(item.platformId)}
                      <div>
                        <strong>${escapeHtml(item.title)}</strong>
                        <div class="card-desc mono">${escapeHtml(item.normalizedUrl)}</div>
                        <div class="card-desc">
                          ${escapeHtml(item.actionType === 'follow' ? 'Follow' : 'Like')} manual ·
                          Estimasi ${escapeHtml(formatReward(item.estimatedReward, item.rewardUnit || unit))}
                        </div>
                      </div>
                    </div>
                  `).join('')}
                </div>
                <button type="button" class="btn btn-success" data-action="open-assistant-add-confirmation">
                  ${ICONS.checkCircle}
                  <span>Tinjau &amp; Konfirmasi Penambahan</span>
                </button>
              ` : `<p class="card-desc">Tidak ada tugas baru yang siap disimpan dari instruksi ini.</p>`}
            </div>
          ` : ''}
        </section>
      ` : ''}

      <section class="kpi-grid section-gap" aria-label="Ringkasan Task Manager">
        <div class="kpi-card">
          <div class="kpi-label"><span>Pending</span>${ICONS.clock}</div>
          <div class="kpi-value">${plan.summary.pending}</div>
          <div class="kpi-meta">Menunggu dikerjakan manual</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>In Progress</span>${ICONS.refresh}</div>
          <div class="kpi-value">${plan.summary.inProgress}</div>
          <div class="kpi-meta">Selesaikan dan verifikasi lebih dulu</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Completed</span>${ICONS.checkCircle}</div>
          <div class="kpi-value">${plan.summary.completed}</div>
          <div class="kpi-meta">${plan.summary.completionRate}% dari tugas yang ditampilkan</div>
        </div>
        <div class="kpi-card kpi-card-accent">
          <div class="kpi-label"><span>Estimasi Reward Aktif</span>${ICONS.award}</div>
          <div class="kpi-value">${escapeHtml(formatRewardBreakdown(plan.summary.estimatedActiveByUnit, unit))}</div>
          <div class="kpi-meta">Dari estimasi tugas tersimpan, bukan reward fiktif atau janji pembayaran</div>
        </div>
      </section>

      <div class="grid-2 section-gap">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Kelompok Platform</h2>
              <p class="card-desc">Jumlah tugas sesuai filter instruksi.</p>
            </div>
          </div>
          <div class="platform-summary-list">
            ${plan.groups.byPlatform.map((group) => `
              <div class="platform-summary-row assistant-group-row">
                <div class="platform-row-top">
                  <div class="platform-row-id">
                    ${platformBadge(group.platformId)}
                    <div>
                      <div class="platform-row-name">${escapeHtml(group.name)}</div>
                      <div class="platform-row-meta">
                        ${group.pending} Pending · ${group.inProgress} In Progress · ${group.completed} Completed
                      </div>
                      <div class="platform-row-meta">${group.like} Like · ${group.follow} Follow</div>
                    </div>
                  </div>
                  <span class="platform-row-reward">${escapeHtml(formatRewardBreakdown(group.estimatedActiveByUnit, unit))}</span>
                </div>
              </div>
            `).join('')}
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Kelompok Like &amp; Follow</h2>
              <p class="card-desc">Estimasi aktif dipisahkan menurut satuan reward.</p>
            </div>
          </div>
          <div class="platform-summary-list">
            ${plan.groups.byAction.map((group) => `
              <div class="platform-summary-row assistant-group-row">
                <div class="platform-row-top">
                  <div>
                    <div class="platform-row-name">${escapeHtml(group.label)}</div>
                    <div class="platform-row-meta">
                      ${group.pending} Pending · ${group.inProgress} In Progress · ${group.completed} Completed
                    </div>
                  </div>
                  <span class="platform-row-reward">${escapeHtml(formatRewardBreakdown(group.estimatedActiveByUnit, unit))}</span>
                </div>
              </div>
            `).join('')}
          </div>
          <div class="divider"></div>
          <p class="card-desc">
            Reward yang sudah tercatat dari buku besar:
            <strong>${escapeHtml(formatRewardBreakdown(plan.summary.earnedByUnit, unit))}</strong>.
            Estimasi aktif dan reward tercatat tidak dicampur.
          </p>
        </section>
      </div>

      <section class="card section-gap">
        <div class="card-header">
          <div>
            <h2 class="card-title">Rekomendasi Urutan Pengerjaan</h2>
            <p class="card-desc">${escapeHtml(plan.strategyLabel)}</p>
          </div>
        </div>
        <div class="policy-list">
          ${plan.recommendations.map((recommendation) => `
            <div class="policy-item">${ICONS.check}<span>${escapeHtml(recommendation)}</span></div>
          `).join('')}
        </div>
      </section>

      <section class="card section-gap">
        <div class="card-header">
          <div>
            <h2 class="card-title">Antrean Tugas (${plan.queue.length})</h2>
            <p class="card-desc">Buka tautan resmi dan lakukan Like/Follow manual satu per satu. Task Manager tidak mengklik apa pun untuk Anda.</p>
          </div>
        </div>
        ${plan.queue.length > 0 ? `
          <div class="task-list">
            ${plan.queue.map((item) => `
              <div class="assistant-queue-item">
                <div class="assistant-queue-meta">
                  <span class="badge badge-action-${escapeHtml(item.task.actionType)}">Antrean #${item.rank}</span>
                  <span>${escapeHtml(item.reasons.join(' · '))}</span>
                </div>
                ${renderTaskCard(item.task, unit)}
              </div>
            `).join('')}
          </div>
        ` : `
          <div class="empty-state">
            <div class="empty-icon">${ICONS.checkCircle}</div>
            <h3 class="empty-title">Antrean kosong</h3>
            <p class="empty-desc">Tidak ada tugas yang cocok dengan instruksi atau filter saat ini.</p>
            <button type="button" class="btn btn-primary btn-sm" data-nav="add">${ICONS.plus}<span>Tambah Tautan</span></button>
          </div>
        `}
      </section>
    </div>
  `;
}

/**
 * 4. RIWAYAT TUGAS (Audit Trail)
 */
export function renderHistoryView({ history, historyFilter, settings }) {
  const unit = settings.rewardUnit;
  const filtered = history.filter((item) => {
    if (historyFilter === 'all') return true;
    return item.eventType === historyFilter;
  });

  const eventMeta = {
    created: { label: 'Ditambahkan', cls: 'ev-created', icon: ICONS.plus },
    started: { label: 'Mulai Dikerjakan', cls: 'ev-started', icon: ICONS.external },
    completed: { label: 'Selesai Terverifikasi', cls: 'ev-completed', icon: ICONS.checkCircle },
    reopened: { label: 'Dibuka Ulang', cls: 'ev-started', icon: ICONS.refresh },
    edited: { label: 'Diperbarui', cls: 'ev-created', icon: ICONS.edit },
    deleted: { label: 'Dihapus', cls: 'ev-deleted', icon: ICONS.trash },
    backup_imported: { label: 'Backup Dipulihkan', cls: 'ev-completed', icon: ICONS.upload }
  };

  return `
    <div class="view-panel">
      <div class="page-header">
        <div>
          <h1 class="page-title">Riwayat Tugas</h1>
          <p class="page-subtitle">Jejak kronologis setiap penambahan, konfirmasi, dan verifikasi reward.</p>
        </div>
      </div>

      <div class="platform-pills" style="margin-bottom:16px;">
        ${[
          ['all', 'Semua'],
          ['completed', 'Selesai'],
          ['started', 'Dikerjakan'],
          ['created', 'Ditambahkan'],
          ['edited', 'Diedit'],
          ['deleted', 'Dihapus']
        ].map(([id, label]) => `
          <button type="button" class="pill-btn ${historyFilter === id ? 'active' : ''}" data-filter-history="${id}">
            ${label}
          </button>
        `).join('')}
      </div>

      <section class="card">
        ${filtered.length > 0
          ? `
            <div class="timeline">
              ${filtered.map((h) => {
                const meta = eventMeta[h.eventType] || eventMeta.created;
                const pf = PLATFORMS[h.platformId];
                return `
                  <div class="timeline-item">
                    <div class="timeline-dot ${meta.cls}">${meta.icon}</div>
                    <div class="timeline-body">
                      <div class="timeline-title">${escapeHtml(h.taskTitle)}</div>
                      <p class="timeline-summary">${escapeHtml(h.summary)}</p>
                      <div class="timeline-meta">
                        <span class="badge badge-neutral">${escapeHtml(meta.label)}</span>
                        ${pf ? `<span>${escapeHtml(pf.name)}</span>` : ''}
                        ${h.rewardDelta !== null && h.rewardDelta !== undefined && h.rewardDelta !== 0
                          ? `<strong style="color:${h.rewardDelta > 0 ? '#047857' : '#B91C1C'};">${h.rewardDelta > 0 ? '+' : ''}${escapeHtml(formatReward(h.rewardDelta, REWARD_UNITS.includes(h.rewardUnit) ? h.rewardUnit : unit))}</strong>`
                          : ''}
                        <span>${escapeHtml(formatDateTime(h.occurredAt))}</span>
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `
          : `
            <div class="empty-state">
              <div class="empty-icon">${ICONS.history}</div>
              <h3 class="empty-title">Belum ada riwayat</h3>
              <p class="empty-desc">Semua aktivitas tugas dan pencatatan reward akan otomatis muncul di sini.</p>
            </div>
          `}
      </section>
    </div>
  `;
}

/**
 * 5. STATISTIK TOTAL TUGAS & REWARD
 */
export function renderStatsView({ stats, settings }) {
  const unit = settings.rewardUnit;
  const maxPfRewardByUnit = Object.fromEntries(REWARD_UNITS.map((rewardUnit) => [
    rewardUnit,
    Math.max(1, ...stats.byPlatform.map((p) => Number(p.earnedByUnit?.[rewardUnit]) || 0))
  ]));
  const platformRewardRows = stats.byPlatform.flatMap((pf) => {
    const rows = REWARD_UNITS
      .map((rewardUnit) => ({ pf, rewardUnit, amount: Number(pf.earnedByUnit?.[rewardUnit]) || 0 }))
      .filter((row) => row.amount !== 0);
    return rows.length > 0 ? rows : [{ pf, rewardUnit: unit, amount: 0 }];
  });
  const maxPfTasks = Math.max(1, ...stats.byPlatform.map((p) => p.total));
  const totalActions = Math.max(1, stats.likeCount + stats.followCount);

  return `
    <div class="view-panel">
      <div class="page-header">
        <div>
          <h1 class="page-title">Statistik &amp; Reward</h1>
          <p class="page-subtitle">Pantau performa penyelesaian tugas terverifikasi dan perolehan reward Anda.</p>
        </div>
      </div>

      <section class="kpi-grid">
        <div class="kpi-card kpi-card-accent">
          <div class="kpi-label"><span>Total Reward Diterima</span>${ICONS.award}</div>
          <div class="kpi-value">${escapeHtml(formatRewardBreakdown(stats.earnedByUnit, unit))}</div>
          <div class="kpi-meta">Dari ${stats.completed} tugas terverifikasi</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Potensi Reward Aktif</span>${ICONS.clock}</div>
          <div class="kpi-value">${escapeHtml(formatRewardBreakdown(stats.potentialByUnit, unit))}</div>
          <div class="kpi-meta">${stats.pending + stats.inProgress} tugas belum selesai</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Tingkat Penyelesaian</span>${ICONS.checkCircle}</div>
          <div class="kpi-value">${stats.completionRate}%</div>
          <div class="kpi-meta">${stats.completed} dari ${stats.total} tugas</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Rasio Like vs Follow</span>${ICONS.stats}</div>
          <div class="kpi-value">${stats.likeCount} / ${stats.followCount}</div>
          <div class="kpi-meta">Like (${Math.round((stats.likeCount / totalActions) * 100)}%) · Follow (${Math.round((stats.followCount / totalActions) * 100)}%)</div>
        </div>
      </section>

      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Distribusi Status Tugas</h2>
              <p class="card-desc">Hanya tugas berstatus Completed yang dihitung sebagai reward diterima.</p>
            </div>
          </div>
          ${renderStatusDonut(stats)}
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Reward per Platform</h2>
              <p class="card-desc">Total reward yang sudah terverifikasi bukti valid.</p>
            </div>
          </div>
          <div class="bar-chart-list">
            ${platformRewardRows.map(({ pf, rewardUnit, amount }) => `
              <div class="bar-row">
                <div class="bar-row-head">
                  <span class="bar-row-name">${ICONS[pf.platformId]} ${escapeHtml(pf.name)}</span>
                  <span class="bar-row-val">${escapeHtml(formatReward(amount, rewardUnit))}</span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" style="width:${amount > 0 ? Math.max(4, Math.round((amount / maxPfRewardByUnit[rewardUnit]) * 100)) : 0}%; background:${pf.color};"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      </div>

      <div class="grid-2 section-gap">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Tren Penyelesaian 7 Hari Terakhir</h2>
              <p class="card-desc">Jumlah tugas yang berhasil diverifikasi setiap hari.</p>
            </div>
          </div>
          ${render7DayTrendChart(stats.last7Days, unit)}
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Total Tugas per Platform</h2>
              <p class="card-desc">Gabungan status Pending, In Progress, dan Completed.</p>
            </div>
          </div>
          <div class="bar-chart-list">
            ${stats.byPlatform.map((pf) => `
              <div class="bar-row">
                <div class="bar-row-head">
                  <span class="bar-row-name">${ICONS[pf.platformId]} ${escapeHtml(pf.name)}</span>
                  <span class="bar-row-val">${pf.total} tugas (${pf.completed} selesai)</span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" style="width:${pf.total > 0 ? Math.max(4, Math.round((pf.total / maxPfTasks) * 100)) : 0}%; background:${pf.color}; opacity:0.85;"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    </div>
  `;
}

/**
 * 6. PENGATURAN, BACKUP & KEAMANAN
 */
export function renderSettingsView({ settings, hasSample }) {
  return `
    <div class="view-panel">
      <div class="page-header">
        <div>
          <h1 class="page-title">Pengaturan &amp; Keamanan</h1>
          <p class="page-subtitle">Atur satuan reward, kelola cadangan data JSON, dan tinjau komitmen keamanan.</p>
        </div>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Preferensi Reward</h2>
              <p class="card-desc">Digunakan sebagai nilai awal saat menambahkan tautan tugas baru.</p>
            </div>
          </div>

          <form id="settings-form" style="display:flex; flex-direction:column; gap:14px;">
            <div class="form-field">
              <label for="setting-unit" class="form-label">Satuan Reward</label>
              <select id="setting-unit" class="select">
                ${REWARD_UNITS.map((u) => `<option value="${u}" ${settings.rewardUnit === u ? 'selected' : ''}>${u}</option>`).join('')}
              </select>
            </div>

            <div class="form-row">
              <div class="form-field">
                <label for="setting-like-reward" class="form-label">Default Reward Like</label>
                <input type="number" min="0" step="1" id="setting-like-reward" class="input num" value="${escapeHtml(settings.defaultLikeReward)}" />
              </div>
              <div class="form-field">
                <label for="setting-follow-reward" class="form-label">Default Reward Follow</label>
                <input type="number" min="0" step="1" id="setting-follow-reward" class="input num" value="${escapeHtml(settings.defaultFollowReward)}" />
              </div>
            </div>

            <button type="submit" class="btn btn-primary">
              ${ICONS.check}
              <span>Simpan Preferensi</span>
            </button>
          </form>
        </section>

        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Cadangan Data (Android Friendly)</h2>
              <p class="card-desc">Data MVP disimpan lokal di browser HP Anda. Unduh backup secara berkala.</p>
            </div>
          </div>

          <div style="display:flex; flex-direction:column; gap:10px;">
            <button type="button" class="btn btn-soft" data-action="export-backup">
              ${ICONS.download}
              <span>Unduh Backup JSON</span>
            </button>

            <label class="btn btn-secondary" style="cursor:pointer;">
              ${ICONS.upload}
              <span>Impor File Backup JSON</span>
              <input type="file" id="import-backup-input" accept="application/json,.json" hidden />
            </label>

            <div class="divider"></div>

            ${hasSample
              ? `<button type="button" class="btn btn-secondary" data-action="prompt-clear-sample">Hapus Data Contoh</button>`
              : `<button type="button" class="btn btn-secondary" data-action="restore-sample">Muat Ulang Data Contoh</button>`
            }

            <button type="button" class="btn btn-danger-soft" data-action="prompt-reset-all">
              ${ICONS.trash}
              <span>Hapus Semua Data Lokal</span>
            </button>
          </div>
        </section>
      </div>

      <section class="card section-gap">
        <div class="card-header">
          <div>
            <h2 class="card-title">Komitmen Keamanan &amp; Kepatuhan</h2>
            <p class="card-desc">Aturan perlindungan aktif yang tertanam pada desain VBOOST AI ASSISTANT.</p>
          </div>
        </div>
        <div class="policy-list">
          <div class="policy-item">${ICONS.shield}<span><strong>Tanpa Otomasi Massal &amp; Tanpa Bot:</strong> Aplikasi tidak melakukan auto-like, auto-follow, scraping, atau engagement palsu.</span></div>
          <div class="policy-item">${ICONS.shield}<span><strong>Konfirmasi Eksplisit Pengguna:</strong> Setiap tindakan Like/Follow dibuka secara manual dan membutuhkan konfirmasi sebelum berpindah ke aplikasi resmi.</span></div>
          <div class="policy-item">${ICONS.shield}<span><strong>Wajib Bukti Valid:</strong> Tugas tidak dapat berstatus <code>Completed</code> dan reward tidak dihitung sebelum konfirmasi manual dicentang dan bukti valid dilampirkan.</span></div>
          <div class="policy-item">${ICONS.shield}<span><strong>Tanpa Password, OTP, atau Cookie:</strong> Aplikasi tidak pernah meminta kredensial media sosial dan tidak menyimpan session cookie maupun token login.</span></div>
          <div class="policy-item">${ICONS.shield}<span><strong>Siap Integrasi Resmi:</strong> Seluruh tautan diarahkan ke domain resmi. Tahap lanjutan dapat terhubung ke database cloud sesuai <code>database/schema.sql</code>.</span></div>
        </div>
      </section>
    </div>
  `;
}

/**
 * 7. MODE KERJA VBOOST — pendamping manual cabinet (Tahap 2C)
 * Semua teks dari pengguna/cabinet yang ditempel selalu di-escape.
 */

function vboostStatusBadge(status) {
  const label = VBOOST_STATUSES[status] || status;
  return `<span class="badge vboost-status vboost-status-${escapeHtml(status)}"><span class="badge-dot"></span>${escapeHtml(label)}</span>`;
}

function vboostTransitionButtons(session) {
  const id = escapeHtml(session.id);
  const button = (next, label, className = 'btn-primary') => `
    <button type="button" class="btn ${className} btn-sm" data-action="vboost-transition" data-session-id="${id}" data-next-status="${escapeHtml(next)}">
      <span>${escapeHtml(label)}</span>
    </button>`;
  switch (session.status) {
    case 'queued':
      return button('in_progress', session.platform === 'surfing' ? 'Saya sudah Visit' : 'Saya sudah Start');
    case 'in_progress':
      return button('proof_ready', 'Pengerjaan manual selesai', 'btn-success');
    case 'proof_ready':
      return button('submitted', 'Bukti sudah dikirim', 'btn-success');
    case 'submitted':
      return [
        button('in_review', 'Tandai In review', 'btn-soft'),
        button('paid', 'Tandai Paid', 'btn-success'),
        button('rejected', 'Tandai Rejected', 'btn-danger-soft')
      ].join('');
    case 'in_review':
      return [
        button('paid', 'Tandai Paid', 'btn-success'),
        button('rejected', 'Tandai Rejected', 'btn-danger-soft')
      ].join('');
    case 'rejected':
      return [
        button('appeal', 'Appeal sudah diajukan', 'btn-soft'),
        button('queued', 'Antre ulang', 'btn-secondary')
      ].join('');
    case 'appeal':
      return [
        button('in_review', 'Kembali In review', 'btn-soft'),
        button('paid', 'Tandai Paid', 'btn-success'),
        button('rejected', 'Ditolak lagi', 'btn-danger-soft')
      ].join('');
    default:
      return '<span class="badge badge-completed">Paid terkunci</span>';
  }
}

function renderVBoostChecklist(session) {
  const steps = buildVBoostChecklist(session);
  return `
    <ol class="vboost-checklist" aria-label="Checklist pengerjaan manual VBoost">
      ${steps.map((step) => `
        <li class="${step.done ? 'is-done' : ''} ${step.current ? 'is-current' : ''}">
          <span class="vboost-check-mark" aria-hidden="true">${step.done ? ICONS.check : ICONS.clock}</span>
          <span>${escapeHtml(step.label)}</span>
        </li>
      `).join('')}
    </ol>
  `;
}

function renderVBoostSessionCard(session, selectedId) {
  const platform = VBOOST_PLATFORMS[session.platform];
  const slots = session.slotsRemaining !== null && session.slotsTotal !== null
    ? `${session.slotsRemaining}/${session.slotsTotal} slot`
    : session.slotsRemaining !== null
      ? `${session.slotsRemaining} slot tersisa`
      : 'Slot tidak dicatat';
  const proofReady = hasRequiredProof(session);
  return `
    <article class="task-card vboost-session-card ${session.id === selectedId ? 'is-selected' : ''}" data-vboost-session="${escapeHtml(session.id)}">
      <div class="task-top">
        <div class="task-main">
          <div class="task-badges">
            ${vboostStatusBadge(session.status)}
            <span class="badge badge-neutral">${escapeHtml(platform.label)} · ${escapeHtml(VBOOST_ACTIONS[session.action])}</span>
            <span class="badge ${proofReady ? 'badge-proof' : 'badge-neutral'}">${session.proofRequired ? `Bukti: ${escapeHtml(VBOOST_PROOF_TYPES[session.proofType])}` : 'Bukti tidak wajib'}</span>
          </div>
          <h3 class="task-title">${escapeHtml(session.title)}</h3>
          <p class="task-url mono">${escapeHtml(session.targetUrl || platform.cabinetUrl)}</p>
        </div>
        <div class="task-reward-box">
          <div class="task-reward-val">${escapeHtml(formatUsd(session.rewardUsd))}</div>
          <div class="task-reward-sub">${escapeHtml(slots)}</div>
        </div>
      </div>

      ${session.linkedAccount ? `<p class="card-desc">Akun tertaut: <strong>${escapeHtml(session.linkedAccount)}</strong></p>` : ''}
      ${session.durationSeconds ? `<p class="card-desc">Durasi surfing: <strong>${escapeHtml(session.durationSeconds)} detik</strong> · satu kunjungan aktif · captcha keluar diselesaikan sendiri.</p>` : ''}
      ${session.instruction ? `<p class="card-desc vboost-instruction">${escapeHtml(session.instruction)}</p>` : ''}
      <div class="vboost-warning">${ICONS.info}<span>${escapeHtml(platform.warning)}</span></div>
      ${session.status === 'rejected' || session.status === 'appeal'
        ? `<div class="form-error">Alasan penolakan: ${escapeHtml(session.rejectionReason)}</div>`
        : ''}
      ${session.proofScreenshot && isSafeImageDataUrl(session.proofScreenshot.dataUrl)
        ? `<div class="task-proof-box"><img src="${escapeHtml(session.proofScreenshot.dataUrl)}" alt="Screenshot bukti lokal" class="task-proof-thumb" /><div><strong>Screenshot bukti tersimpan lokal</strong><br /><span>${escapeHtml(session.proofScreenshot.fileName)}</span></div></div>`
        : ''}
      ${session.proofNote ? `<div class="task-proof-box">${ICONS.checkCircle}<div><strong>Catatan bukti</strong><br /><span>${escapeHtml(session.proofNote)}</span></div></div>` : ''}

      ${renderVBoostChecklist(session)}

      <div class="task-actions vboost-actions">
        <a class="btn btn-secondary btn-sm" href="${escapeHtml(platform.cabinetUrl)}" target="_blank" rel="noopener noreferrer">
          ${ICONS.external}<span>Buka cabinet</span>
        </a>
        ${session.targetUrl ? `
          <a class="btn btn-soft btn-sm" href="${escapeHtml(session.targetUrl)}" target="_blank" rel="noopener noreferrer">
            ${ICONS.external}<span>Buka target</span>
          </a>` : ''}
        <button type="button" class="btn btn-ghost btn-sm" data-action="vboost-copy" data-session-id="${escapeHtml(session.id)}">
          ${ICONS.copy}<span>Salin judul/instruksi</span>
        </button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="vboost-select" data-session-id="${escapeHtml(session.id)}">
          <span>Detail &amp; bukti</span>
        </button>
        ${vboostTransitionButtons(session)}
      </div>
      <div class="task-actions vboost-actions vboost-card-tools">
        <button type="button" class="btn btn-ghost btn-sm" data-action="vboost-edit" data-session-id="${escapeHtml(session.id)}" ${session.status === 'paid' ? 'disabled' : ''}>
          ${ICONS.edit}<span>Edit</span>
        </button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="vboost-delete" data-session-id="${escapeHtml(session.id)}">
          ${ICONS.trash}<span>Hapus catatan</span>
        </button>
        <span class="form-hint">Diperbarui ${escapeHtml(formatDateTime(session.updatedAt))}</span>
      </div>
    </article>
  `;
}

function vboostOptions(options, selected) {
  return Object.entries(options).map(([value, label]) => `
    <option value="${escapeHtml(value)}" ${value === selected ? 'selected' : ''}>${escapeHtml(label)}</option>
  `).join('');
}

function renderVBoostDraftForm({ draft, editingId, warnings }) {
  const platform = VBOOST_PLATFORMS[draft.platform] || VBOOST_PLATFORMS.other;
  return `
    <form id="vboost-work-form" class="vboost-form">
      <div class="form-row">
        <div class="form-field">
          <label for="vboost-platform" class="form-label">Platform</label>
          <select id="vboost-platform" class="select">
            ${VBOOST_PLATFORM_LIST.map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === draft.platform ? 'selected' : ''}>${escapeHtml(item.label)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label for="vboost-action" class="form-label">Aksi</label>
          <select id="vboost-action" class="select">${vboostOptions(VBOOST_ACTIONS, draft.action)}</select>
        </div>
      </div>
      <div class="form-field">
        <label for="vboost-title" class="form-label">Judul / target tugas</label>
        <input id="vboost-title" class="input" maxlength="240" value="${escapeHtml(draft.title || '')}" placeholder="Contoh: username, judul video, domain surfing, atau deskripsi singkat" required />
      </div>
      <div class="form-row">
        <div class="form-field">
          <label for="vboost-target-url" class="form-label">URL target (opsional)</label>
          <input id="vboost-target-url" class="input" type="url" value="${escapeHtml(draft.targetUrl || '')}" placeholder="https://..." />
          <span class="form-hint">Isi hanya bila URL tampil di cabinet/setelah Start. Bagian cabinet: ${escapeHtml(platform.cabinetUrl)}</span>
        </div>
        <div class="form-field">
          <label for="vboost-linked-account" class="form-label">Label akun tertaut (opsional)</label>
          <input id="vboost-linked-account" class="input" maxlength="80" value="${escapeHtml(draft.linkedAccount || '')}" placeholder="Nama/username saja — jangan password" />
        </div>
      </div>
      <div class="form-field">
        <label for="vboost-instruction" class="form-label">Instruksi dari cabinet</label>
        <textarea id="vboost-instruction" class="textarea" maxlength="2000" placeholder="Tempel atau tulis instruksi tugas">${escapeHtml(draft.instruction || '')}</textarea>
      </div>
      <div class="vboost-form-grid">
        <div class="form-field">
          <label for="vboost-reward" class="form-label">Reward (USD)</label>
          <input id="vboost-reward" class="input num" type="number" min="0" step="0.000001" value="${escapeHtml(draft.rewardUsd ?? 0)}" required />
        </div>
        <div class="form-field">
          <label for="vboost-slots-remaining" class="form-label">Slot tersisa</label>
          <input id="vboost-slots-remaining" class="input num" type="number" min="0" step="1" value="${draft.slotsRemaining ?? ''}" />
        </div>
        <div class="form-field">
          <label for="vboost-slots-total" class="form-label">Total slot</label>
          <input id="vboost-slots-total" class="input num" type="number" min="0" step="1" value="${draft.slotsTotal ?? ''}" />
        </div>
        <div class="form-field">
          <label for="vboost-duration" class="form-label">Durasi detik</label>
          <input id="vboost-duration" class="input num" type="number" min="1" step="1" value="${draft.durationSeconds ?? ''}" placeholder="Surfing: 5/10/20" />
        </div>
      </div>
      <div class="form-row">
        <label class="check-card">
          <input type="checkbox" id="vboost-proof-required" ${draft.proofRequired ? 'checked' : ''} />
          <span class="check-card-label">Bukti wajib sebelum status Bukti siap</span>
        </label>
        <div class="form-field">
          <label for="vboost-proof-type" class="form-label">Jenis bukti</label>
          <select id="vboost-proof-type" class="select">${vboostOptions(VBOOST_PROOF_TYPES, draft.proofType)}</select>
        </div>
      </div>
      <div class="form-field">
        <label for="vboost-notes" class="form-label">Catatan pribadi (opsional)</label>
        <textarea id="vboost-notes" class="textarea vboost-notes" maxlength="2000">${escapeHtml(draft.notes || '')}</textarea>
      </div>
      ${warnings?.length ? `<div class="assistant-warning-list">${warnings.map((warning) => `<div class="vboost-warning">${ICONS.info}<span>${escapeHtml(warning)}</span></div>`).join('')}</div>` : ''}
      <label class="check-card">
        <input type="checkbox" id="vboost-confirm-save" />
        <span class="check-card-label">Saya sudah memeriksa pratinjau ini. Simpan hanya sebagai catatan lokal; aplikasi tidak mengambil tugas dari VBoost.</span>
      </label>
      <div class="vboost-actions">
        <button type="submit" class="btn btn-primary">
          ${ICONS.check}<span>${editingId ? 'Simpan perubahan' : 'Simpan ke antrean'}</span>
        </button>
        <button type="button" class="btn btn-ghost" data-action="vboost-clear-draft">Bersihkan form</button>
      </div>
    </form>
  `;
}

function renderVBoostDetail({ session, proofDraft, timer }) {
  if (!session) {
    return `
      <section class="card">
        <div class="empty-state">
          <div class="empty-icon">${ICONS.tasks}</div>
          <h3 class="empty-title">Belum ada sesi dipilih</h3>
          <p class="empty-desc">Tambahkan tugas dari cabinet atau pilih Detail &amp; bukti pada kartu antrean.</p>
        </div>
      </section>
    `;
  }
  const platform = VBOOST_PLATFORMS[session.platform];
  const screenshot = proofDraft?.sessionId === session.id
    ? proofDraft.screenshot
    : session.proofScreenshot;
  const proofNote = proofDraft?.sessionId === session.id
    ? proofDraft.proofNote
    : session.proofNote;
  const timerRemaining = timer?.sessionId === session.id
    ? timer.remaining
    : session.durationSeconds;
  return `
    <section class="card vboost-detail" id="vboost-detail">
      <div class="card-header">
        <div>
          <h2 class="card-title">Detail &amp; Bukti Lokal</h2>
          <p class="card-desc">${escapeHtml(platform.label)} · ${escapeHtml(VBOOST_ACTIONS[session.action])} · ${escapeHtml(formatUsd(session.rewardUsd))}</p>
        </div>
        ${vboostStatusBadge(session.status)}
      </div>
      <h3 class="task-title">${escapeHtml(session.title)}</h3>
      <div class="vboost-warning">${ICONS.shield}<span>${escapeHtml(platform.warning)}</span></div>
      ${renderVBoostChecklist(session)}

      ${session.platform === 'surfing' ? `
        <div class="vboost-timer" aria-live="polite">
          <div>
            <div class="kpi-label"><span>Timer surfing manual</span>${ICONS.clock}</div>
            <div class="vboost-timer-value" id="vboost-timer-value">${escapeHtml(timerRemaining ?? '—')}</div>
            <p class="form-hint">Timer hanya pengingat lokal. Ia tidak membuka situs, tidak mengklik, dan tidak menyelesaikan captcha.</p>
          </div>
          <div class="vboost-actions">
            <button type="button" class="btn btn-primary btn-sm" data-action="vboost-timer-start" data-session-id="${escapeHtml(session.id)}">Mulai timer</button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="vboost-timer-pause">Jeda</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="vboost-timer-reset" data-session-id="${escapeHtml(session.id)}">Reset</button>
          </div>
        </div>
      ` : ''}

      <div class="form-field">
        <label for="vboost-proof-note" class="form-label">Catatan bukti lokal</label>
        <textarea id="vboost-proof-note" class="textarea vboost-notes" maxlength="2000" placeholder="Contoh: Sudah dikerjakan manual dengan akun tertaut yang benar; screenshot siap dikirim di cabinet.">${escapeHtml(proofNote || '')}</textarea>
      </div>
      <div class="form-field">
        <span class="form-label">Screenshot bukti lokal</span>
        <label class="file-drop" for="vboost-proof-file">
          ${screenshot && isSafeImageDataUrl(screenshot.dataUrl)
            ? `<img src="${escapeHtml(screenshot.dataUrl)}" alt="Pratinjau screenshot bukti VBoost" class="proof-preview-img" />`
            : ICONS.image}
          <span>${screenshot ? escapeHtml(screenshot.fileName) : 'Ketuk untuk memilih screenshot dari galeri'}</span>
          <span class="form-hint">Dikompresi dan divalidasi lokal. Anda tetap mengunggah bukti sendiri ke cabinet bila diminta.</span>
          <input type="file" id="vboost-proof-file" accept="image/jpeg,image/png,image/webp" hidden />
        </label>
      </div>
      <div class="vboost-actions">
        <button type="button" class="btn btn-soft btn-sm" data-action="vboost-save-proof" data-session-id="${escapeHtml(session.id)}">
          ${ICONS.check}<span>Simpan bukti lokal</span>
        </button>
        <a class="btn btn-secondary btn-sm" href="${escapeHtml(platform.cabinetUrl)}" target="_blank" rel="noopener noreferrer">${ICONS.external}<span>Buka bagian cabinet</span></a>
        <a class="btn btn-ghost btn-sm" href="${escapeHtml(VBOOST_HISTORY_URL)}" target="_blank" rel="noopener noreferrer">${ICONS.history}<span>History &amp; appeals</span></a>
      </div>
      <p class="form-hint">Status lokal hanya berubah setelah Anda mengonfirmasi langkah yang benar-benar sudah dilakukan di cabinet.</p>
    </section>
  `;
}

export function renderVBoostWorkView({
  workState,
  filters = { platform: 'all', status: 'all', search: '' },
  pasteDraft = '',
  draft,
  draftWarnings = [],
  editingId = null,
  selectedId = null,
  proofDraft = null,
  timer = null
}) {
  const sessions = workState?.sessions || [];
  const summary = summarizeVBoostWork(sessions, workState?.payoutTargetUsd);
  const visibleSessions = filterVBoostWorkSessions(sessions, filters);
  const selected = sessions.find((session) => session.id === selectedId)
    || visibleSessions[0]
    || sessions[0]
    || null;
  const safeDraft = draft || {
    platform: 'instagram',
    action: 'like',
    title: '',
    targetUrl: '',
    linkedAccount: '',
    instruction: '',
    rewardUsd: 0,
    slotsRemaining: null,
    slotsTotal: null,
    durationSeconds: null,
    proofRequired: true,
    proofType: 'screenshot',
    notes: ''
  };

  return `
    <div class="view-panel vboost-work-view">
      <div class="page-header">
        <div>
          <h1 class="page-title">Kerja VBoost</h1>
          <p class="page-subtitle">Pendamping manual cabinet untuk antrean, checklist, bukti lokal, dan status reward.</p>
        </div>
        <div class="page-header-actions">
          <a class="btn btn-primary" href="https://vboost.io/cabinet" target="_blank" rel="noopener noreferrer">
            ${ICONS.external}<span>Buka cabinet VBoost</span>
          </a>
        </div>
      </div>

      <div class="safety-strip assistant-mode-strip">
        ${ICONS.shield}
        <div>
          <strong>Tidak terhubung langsung ke akun VBoost.</strong>
          Aplikasi ini tidak mengambil tugas, tidak menekan Start/Visit, tidak melakukan aksi sosial, tidak menyelesaikan captcha, dan tidak mengirim bukti.
          Anda mengerjakan dan submit sendiri di cabinet; aplikasi membantu mencatatnya dengan aman.
        </div>
      </div>

      <section class="kpi-grid vboost-kpi-grid" aria-label="Ringkasan Mode Kerja VBoost">
        <div class="kpi-card kpi-card-accent">
          <div class="kpi-label"><span>Paid dari catatan lokal</span>${ICONS.award}</div>
          <div class="kpi-value">${escapeHtml(formatUsd(summary.paidUsd))}</div>
          <div class="kpi-meta">Bukan saldo Main yang terhubung langsung.</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Potensi antre</span>${ICONS.tasks}</div>
          <div class="kpi-value">${escapeHtml(formatUsd(summary.queuedUsd))}</div>
          <div class="kpi-meta">${summary.counts.queued} antre · ${escapeHtml(formatUsd(summary.activeUsd))} sedang dikerjakan/bukti siap</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Terkirim / review / appeal</span>${ICONS.clock}</div>
          <div class="kpi-value">${escapeHtml(formatUsd(summary.submittedUsd))}</div>
          <div class="kpi-meta">${summary.counts.submitted} terkirim · ${summary.counts.in_review} in review · ${summary.counts.appeal} appeal</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Progres target payout pribadi</span>${ICONS.checkCircle}</div>
          <div class="kpi-value">${escapeHtml(summary.payoutProgressPercent)}%</div>
          <div class="kpi-meta">${escapeHtml(formatUsd(summary.paidUsd))} dari target ${escapeHtml(formatUsd(summary.payoutTargetUsd))}; kurang ${escapeHtml(formatUsd(summary.payoutRemainingUsd))}</div>
          <div class="progress-track" aria-hidden="true"><div class="progress-fill" style="width:${escapeHtml(summary.payoutProgressPercent)}%; background:var(--primary);"></div></div>
        </div>
      </section>

      <section class="card vboost-status-summary" aria-label="Jumlah sesi per status">
        <div class="vboost-status-list">
          ${Object.entries(VBOOST_STATUSES).map(([status, label]) => `
            <span class="badge vboost-status vboost-status-${escapeHtml(status)}">${escapeHtml(label)}: ${escapeHtml(summary.counts[status])}</span>
          `).join('')}
        </div>
        <form id="vboost-payout-form" class="vboost-payout-form">
          <div class="form-field">
            <label for="vboost-payout-target" class="form-label">Target payout pribadi (USD)</label>
            <input id="vboost-payout-target" class="input num" type="number" min="0" step="0.000001" value="${escapeHtml(summary.payoutTargetUsd)}" />
            <span class="form-hint">Dapat diubah. Ini target catatan lokal, bukan klaim minimum payout resmi.</span>
          </div>
          <button type="submit" class="btn btn-soft btn-sm">Simpan target</button>
        </form>
      </section>

      <div class="grid-asymmetric vboost-layout">
        <div class="vboost-main-column">
          <section class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Tambah Cepat dari Cabinet</h2>
                <p class="card-desc">Salin teks kartu tugas dari cabinet, tempel di sini, lalu periksa pratinjau sebelum disimpan.</p>
              </div>
            </div>
            <div class="form-field">
              <label for="vboost-paste-input" class="form-label">Teks kartu tugas</label>
              <textarea id="vboost-paste-input" class="textarea" maxlength="10000" placeholder="Contoh: Instagram Like @target $0.0057 6/50 Start">${escapeHtml(pasteDraft)}</textarea>
            </div>
            <div class="vboost-actions">
              <button type="button" class="btn btn-primary" data-action="vboost-parse-paste">${ICONS.search}<span>Baca teks &amp; buat pratinjau</span></button>
              <button type="button" class="btn btn-ghost" data-action="vboost-clear-paste">Bersihkan tempelan</button>
            </div>
            <div class="divider"></div>
            <h3 class="card-title">${editingId ? 'Edit Sesi Kerja' : 'Pratinjau / Form Manual'}</h3>
            <p class="card-desc">Parser hanya membantu mengisi form. Tidak ada yang disimpan sebelum Anda mencentang konfirmasi dan menekan simpan.</p>
            ${renderVBoostDraftForm({ draft: safeDraft, editingId, warnings: draftWarnings })}
          </section>

          <section class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Antrean Kerja</h2>
                <p class="card-desc">Bukti siap dan In progress didahulukan; antrean berikutnya diurutkan reward terbesar lalu slot tersisa terkecil.</p>
              </div>
            </div>
            <div class="filter-toolbar">
              <div class="filter-controls-row">
                <div class="search-box">
                  ${ICONS.search}
                  <input id="vboost-search-input" class="input" type="search" value="${escapeHtml(filters.search || '')}" placeholder="Cari judul, akun, instruksi..." aria-label="Cari sesi Kerja VBoost" />
                </div>
                <select id="vboost-platform-filter" class="select" aria-label="Filter platform VBoost">
                  <option value="all" ${filters.platform === 'all' ? 'selected' : ''}>Semua platform</option>
                  ${VBOOST_PLATFORM_LIST.map((item) => `<option value="${escapeHtml(item.id)}" ${filters.platform === item.id ? 'selected' : ''}>${escapeHtml(item.label)}</option>`).join('')}
                </select>
                <select id="vboost-status-filter" class="select" aria-label="Filter status VBoost">
                  <option value="all" ${filters.status === 'all' ? 'selected' : ''}>Semua status</option>
                  ${Object.entries(VBOOST_STATUSES).map(([value, label]) => `<option value="${escapeHtml(value)}" ${filters.status === value ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}
                </select>
              </div>
            </div>
            ${visibleSessions.length ? `
              <div class="task-list">${visibleSessions.map((session) => renderVBoostSessionCard(session, selected?.id)).join('')}</div>
            ` : `
              <div class="empty-state">
                <div class="empty-icon">${ICONS.checkCircle}</div>
                <h3 class="empty-title">Tidak ada sesi pada filter ini</h3>
                <p class="empty-desc">Buka cabinet, pilih tugas, salin detail kartunya, lalu tambahkan sebagai catatan lokal.</p>
              </div>
            `}
          </section>
        </div>

        <div class="vboost-side-column">
          ${renderVBoostDetail({ session: selected, proofDraft, timer })}
          <section class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Backup Mode Kerja</h2>
                <p class="card-desc">Terpisah dari backup lama agar data Tahap 1/2A/2B tetap kompatibel.</p>
              </div>
            </div>
            <div class="vboost-actions">
              <button type="button" class="btn btn-soft btn-sm" data-action="vboost-export">${ICONS.download}<span>Ekspor JSON</span></button>
              <label class="btn btn-secondary btn-sm">
                ${ICONS.upload}<span>Impor JSON</span>
                <input type="file" id="vboost-import-input" accept="application/json,.json" hidden />
              </label>
            </div>
            <p class="form-hint">Impor mengganti seluruh data Mode Kerja VBoost setelah validasi ketat. Ekspor dulu bila ingin menyimpan salinan saat ini.</p>
          </section>
          <section class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Alur Aman</h2>
                <p class="card-desc">Gunakan aplikasi ini berdampingan dengan cabinet.</p>
              </div>
            </div>
            <ol class="vboost-flow-list">
              <li>Pilih tugas dan tekan Start/Visit sendiri di cabinet.</li>
              <li>Salin detail kartu ke form ini dan simpan sebagai antrean.</li>
              <li>Kerjakan manual di aplikasi/situs resmi.</li>
              <li>Siapkan screenshot/catatan, lalu submit sendiri di cabinet.</li>
              <li>Tandai Submitted, In review, Paid, Rejected, atau Appeal sesuai cabinet.</li>
            </ol>
          </section>
        </div>
      </div>
    </div>
  `;
}

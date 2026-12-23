/**
 * VBOOST AI ASSISTANT — Pengendali Utama Aplikasi
 */

import {
  PLATFORMS,
  ICONS,
  escapeHtml,
  formatReward,
  formatDateTime,
  isSafeHttpUrl,
  isSafeImageDataUrl,
  REWARD_UNITS
} from './config.js';

import { parseBulkTaskText } from './linkParser.js';
import {
  TASK_MANAGER_EXAMPLES,
  analyzeIndonesianInstruction
} from './taskManager.js';

import {
  initStorage,
  getStorageWarning,
  getState,
  getSettings,
  updateSettings,
  getTasks,
  getTaskById,
  addTasks,
  startTaskWithConfirmation,
  completeTaskWithProof,
  reopenTask,
  updateTaskDetails,
  deleteTask,
  hasSampleData,
  clearSampleData,
  restoreSampleData,
  resetAllData,
  computeStats,
  exportBackupJson,
  importBackupJson
} from './storage.js';

import {
  renderDashboardView,
  renderTasksView,
  renderAssistantView,
  renderAddView,
  renderHistoryView,
  renderStatsView,
  renderSettingsView
} from './ui.js';

const VALID_VIEWS = ['dashboard', 'tasks', 'assistant', 'add', 'history', 'stats', 'settings'];

const appState = {
  view: 'dashboard',
  filters: {
    platform: 'all',
    status: 'all',
    action: 'all',
    search: '',
    sort: 'newest'
  },
  historyFilter: 'all',
  parserDraft: '',
  parsedResults: [],
  assistantDraft: '',
  assistantAnalyzed: false,
  verifyProofState: {
    type: 'note',
    fileName: '',
    mime: null,
    sizeKb: null,
    previewDataUrl: null
  }
};

function taskRewardUnit(task) {
  return REWARD_UNITS.includes(task?.rewardUnit) ? task.rewardUnit : getSettings().rewardUnit;
}

let mainEl;
let modalRootEl;
let toastRegionEl;

function showToast(message, type = 'info') {
  if (!toastRegionEl) return;
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', 'status');
  el.textContent = message;
  toastRegionEl.appendChild(el);

  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'opacity 180ms ease, transform 180ms ease';
    setTimeout(() => el.remove(), 200);
  }, 3400);
}

function setView(viewName, { pushHash = true } = {}) {
  const next = VALID_VIEWS.includes(viewName) ? viewName : 'dashboard';
  appState.view = next;
  if (pushHash && window.location.hash !== `#${next}`) {
    window.location.hash = `#${next}`;
  }
  renderApp();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateNavActiveState() {
  const activeCount = getTasks().filter((t) => t.status !== 'completed').length;
  const badgeEl = document.getElementById('sidebar-tasks-badge');
  if (badgeEl) {
    badgeEl.textContent = activeCount > 0 ? String(activeCount) : '';
    badgeEl.hidden = activeCount === 0;
  }

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    const isCurrent = btn.getAttribute('data-nav') === appState.view;
    if (btn.classList.contains('nav-link') || btn.classList.contains('bottom-nav-item')) {
      btn.classList.toggle('active', isCurrent);
      btn.setAttribute('aria-current', isCurrent ? 'page' : 'false');
    }
  });

  const viewTitles = {
    dashboard: 'Dashboard',
    tasks: 'Daftar Tugas',
    assistant: 'AI Task Manager',
    add: 'Tambah Tautan',
    history: 'Riwayat',
    stats: 'Statistik',
    settings: 'Pengaturan'
  };
  const mobileSub = document.getElementById('mobile-page-label');
  if (mobileSub) {
    mobileSub.textContent = viewTitles[appState.view] || 'Asisten Tugas';
  }
}

function renderApp() {
  const state = getState();
  const settings = getSettings();
  const stats = computeStats();
  const sample = hasSampleData();

  let html = '';
  switch (appState.view) {
    case 'tasks':
      html = renderTasksView({
        tasks: state.tasks,
        filters: appState.filters,
        settings,
        hasSample: sample
      });
      break;
    case 'assistant': {
      const assistantAnalysis = appState.assistantAnalyzed
        ? analyzeIndonesianInstruction(appState.assistantDraft, {
            tasks: state.tasks,
            rewardEntries: state.rewardEntries,
            settings
          })
        : null;
      html = renderAssistantView({
        tasks: state.tasks,
        rewardEntries: state.rewardEntries,
        settings,
        hasSample: sample,
        assistantDraft: appState.assistantDraft,
        assistantAnalysis
      });
      break;
    }
    case 'add':
      html = renderAddView({
        parserDraft: appState.parserDraft,
        parsedResults: appState.parsedResults,
        settings
      });
      break;
    case 'history':
      html = renderHistoryView({
        history: state.history,
        historyFilter: appState.historyFilter,
        settings
      });
      break;
    case 'stats':
      html = renderStatsView({ stats, settings });
      break;
    case 'settings':
      html = renderSettingsView({ settings, hasSample: sample });
      break;
    case 'dashboard':
    default:
      html = renderDashboardView({
        tasks: state.tasks,
        rewardEntries: state.rewardEntries,
        stats,
        settings,
        hasSample: sample
      });
      break;
  }

  mainEl.innerHTML = html;
  updateNavActiveState();
}

/* =====================================================================
   Modal System
   ===================================================================== */

function openModal(html) {
  modalRootEl.innerHTML = `
    <div class="modal-dialog" role="dialog" aria-modal="true">
      ${html}
    </div>
  `;
  modalRootEl.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  modalRootEl.hidden = true;
  modalRootEl.innerHTML = '';
  document.body.style.overflow = '';
}

function showStartTaskModal(taskId) {
  const task = getTaskById(taskId);
  if (!task) return;
  const pf = PLATFORMS[task.platformId];
  const actionLabel = task.actionType === 'follow' ? 'Follow' : 'Like';

  openModal(`
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Konfirmasi Tindakan Manual</h2>
        <p class="modal-subtitle">${escapeHtml(pf.name)} · Aksi ${actionLabel}</p>
      </div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="Tutup">${ICONS.close}</button>
    </div>
    <div class="modal-body">
      <div class="modal-info-box">
        <strong>${escapeHtml(task.title)}</strong><br />
        <span class="mono" style="font-size:12px; color:var(--ink-muted);">${escapeHtml(task.normalizedUrl)}</span>
      </div>
      <div class="safety-strip">
        ${ICONS.shield}
        <div>
          Anda akan membuka tautan resmi <strong>${escapeHtml(pf.name)}</strong> di tab/aplikasi baru. Lakukan tindakan <strong>${actionLabel}</strong> secara manual. Tidak ada bot atau aksi otomatis.
        </div>
      </div>
      <label class="check-card">
        <input type="checkbox" id="confirm-open-checkbox" checked />
        <span class="check-card-label">Saya paham dan akan melakukan ${actionLabel} secara manual melalui aplikasi/situs resmi ${escapeHtml(pf.name)}.</span>
      </label>
      <div id="modal-error-slot"></div>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-secondary" data-action="close-modal">Batal</button>
      <button type="button" class="btn btn-primary" data-action="confirm-start-task" data-task-id="${escapeHtml(task.id)}">
        ${ICONS.external}
        <span>Buka ${escapeHtml(pf.name)} &amp; Mulai</span>
      </button>
    </div>
  `);
}

function renderVerifyProofInputs(type) {
  if (type === 'url') {
    return `
      <div class="form-field">
        <label for="proof-input-ref" class="form-label">Tautan Bukti (Screenshot Drive / Cloud)</label>
        <input type="url" id="proof-input-ref" class="input" placeholder="https://drive.google.com/..." />
        <span class="form-hint">Masukkan tautan https:// ke bukti tangkapan layar yang dapat diverifikasi.</span>
      </div>
    `;
  }

  if (type === 'screenshot') {
    const { fileName, previewDataUrl } = appState.verifyProofState;
    return `
      <div class="form-field">
        <span class="form-label">Unggah Screenshot Bukti</span>
        <label class="file-drop" for="proof-file-input">
          ${isSafeImageDataUrl(previewDataUrl)
            ? `<img src="${escapeHtml(previewDataUrl)}" alt="Pratinjau screenshot" class="proof-preview-img" />`
            : `${ICONS.image}`}
          <span style="font-size:13px; font-weight:600; color:var(--ink-primary);">
            ${fileName ? escapeHtml(fileName) : 'Ketuk untuk memilih gambar dari galeri HP'}
          </span>
          <span class="form-hint">Otomatis dikompresi agar hemat memori browser lokal.</span>
          <input type="file" id="proof-file-input" accept="image/*" hidden />
        </label>
      </div>
    `;
  }

  return `
    <div class="form-field">
      <label for="proof-input-ref" class="form-label">Catatan Verifikasi Bukti</label>
      <textarea id="proof-input-ref" class="textarea" style="min-height:88px;" placeholder="Contoh: Sudah Like manual lewat aplikasi resmi pukul 10.20 WIB, tombol Like sudah aktif."></textarea>
      <span class="form-hint">Wajib minimal 5 karakter sebagai catatan verifikasi sebelum reward dihitung.</span>
    </div>
  `;
}

function showVerifyModal(taskId) {
  const task = getTaskById(taskId);
  if (!task) return;
  const pf = PLATFORMS[task.platformId];
  const unit = taskRewardUnit(task);
  const actionLabel = task.actionType === 'follow' ? 'Follow' : 'Like';

  appState.verifyProofState = {
    type: 'note',
    fileName: '',
    mime: null,
    sizeKb: null,
    previewDataUrl: null
  };

  openModal(`
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Verifikasi &amp; Selesaikan Tugas</h2>
        <p class="modal-subtitle">Wajib bukti valid sebelum status menjadi Completed.</p>
      </div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="Tutup">${ICONS.close}</button>
    </div>
    <div class="modal-body">
      <div class="modal-info-box">
        <strong>${escapeHtml(task.title)}</strong><br />
        <span>${escapeHtml(pf.name)} · ${actionLabel}</span>
      </div>

      <div class="form-field">
        <span class="form-label">Pilih Jenis Bukti Valid</span>
        <div class="proof-type-tabs" role="tablist">
          <button type="button" class="proof-tab active" data-proof-type="note">Catatan</button>
          <button type="button" class="proof-tab" data-proof-type="url">Tautan Bukti</button>
          <button type="button" class="proof-tab" data-proof-type="screenshot">Screenshot</button>
        </div>
      </div>

      <div id="proof-input-container">
        ${renderVerifyProofInputs('note')}
      </div>

      <div class="form-field">
        <label for="verify-reward-input" class="form-label">Reward Aktual Diterima (${escapeHtml(unit)})</label>
        <input type="number" min="0" step="1" id="verify-reward-input" class="input num" value="${escapeHtml(task.estimatedReward)}" />
        <span class="form-hint">Sesuaikan jika reward akhir berbeda dari estimasi awal (${escapeHtml(formatReward(task.estimatedReward, unit))}).</span>
      </div>

      <label class="check-card">
        <input type="checkbox" id="confirm-done-checkbox" />
        <span class="check-card-label">Saya menyatakan telah melakukan tindakan <strong>${actionLabel}</strong> secara manual di aplikasi/situs resmi ${escapeHtml(pf.name)} dan bukti di atas valid.</span>
      </label>

      <div id="modal-error-slot"></div>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-secondary" data-action="close-modal">Batal</button>
      <button type="button" class="btn btn-success" data-action="submit-verify-task" data-task-id="${escapeHtml(task.id)}">
        ${ICONS.checkCircle}
        <span>Simpan Terverifikasi</span>
      </button>
    </div>
  `);
}

function showProofModal(taskId) {
  const task = getTaskById(taskId);
  if (!task || !task.proof) return;
  const unit = taskRewardUnit(task);
  const pf = PLATFORMS[task.platformId];
  const proofTypeLabel = task.proof.type === 'url'
    ? 'Tautan Bukti'
    : task.proof.type === 'screenshot'
      ? 'Screenshot'
      : 'Catatan Manual';

  openModal(`
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Bukti Verifikasi Tugas</h2>
        <p class="modal-subtitle">${escapeHtml(pf.name)} · Terverifikasi ${escapeHtml(formatDateTime(task.proof.verifiedAt))}</p>
      </div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="Tutup">${ICONS.close}</button>
    </div>
    <div class="modal-body">
      <div class="modal-info-box">
        <strong>${escapeHtml(task.title)}</strong><br />
        <span>Reward tercatat: <strong>${escapeHtml(formatReward(task.actualReward ?? task.estimatedReward, unit))}</strong></span>
      </div>
      <div class="form-field">
        <span class="form-label">Jenis Bukti: ${escapeHtml(proofTypeLabel)}</span>
        ${isSafeImageDataUrl(task.proof.previewDataUrl)
          ? `<img src="${escapeHtml(task.proof.previewDataUrl)}" alt="Bukti screenshot tugas" style="width:100%; max-height:280px; object-fit:contain; border-radius:10px; border:1px solid var(--border-subtle);" />`
          : ''}
        <div class="modal-info-box">
          ${task.proof.type === 'url' && isSafeHttpUrl(task.proof.reference)
            ? `<a href="${escapeHtml(task.proof.reference)}" target="_blank" rel="noopener noreferrer">${escapeHtml(task.proof.reference)}</a>`
            : escapeHtml(task.proof.reference)}
          ${task.proof.sizeKb ? `<div class="form-hint" style="margin-top:4px;">Ukuran file asli: ${escapeHtml(task.proof.sizeKb)} KB</div>` : ''}
        </div>
      </div>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-primary" data-action="close-modal">Tutup</button>
    </div>
  `);
}

function showEditModal(taskId) {
  const task = getTaskById(taskId);
  if (!task) return;
  const unit = taskRewardUnit(task);

  openModal(`
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Edit Detail Tugas</h2>
        <p class="modal-subtitle">${escapeHtml(PLATFORMS[task.platformId].name)}</p>
      </div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="Tutup">${ICONS.close}</button>
    </div>
    <div class="modal-body">
      <div class="form-field">
        <label for="edit-title" class="form-label">Judul Tugas</label>
        <input type="text" id="edit-title" class="input" value="${escapeHtml(task.title)}" />
      </div>
      <div class="form-row">
        <div class="form-field">
          <label for="edit-action" class="form-label">Tindakan</label>
          <select id="edit-action" class="select">
            <option value="like" ${task.actionType === 'like' ? 'selected' : ''}>Like</option>
            <option value="follow" ${task.actionType === 'follow' ? 'selected' : ''}>Follow</option>
          </select>
        </div>
        <div class="form-field">
          <label for="edit-reward" class="form-label">Estimasi (${escapeHtml(unit)})</label>
          <input type="number" min="0" step="1" id="edit-reward" class="input num" value="${escapeHtml(task.estimatedReward)}" />
        </div>
      </div>
      <div class="form-field">
        <label for="edit-notes" class="form-label">Catatan (Opsional)</label>
        <textarea id="edit-notes" class="textarea" style="min-height:84px;">${escapeHtml(task.notes || '')}</textarea>
      </div>
      <div id="modal-error-slot"></div>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-secondary" data-action="close-modal">Batal</button>
      <button type="button" class="btn btn-primary" data-action="submit-edit-task" data-task-id="${escapeHtml(task.id)}">Simpan Perubahan</button>
    </div>
  `);
}


function currentAssistantAnalysis() {
  const state = getState();
  return analyzeIndonesianInstruction(appState.assistantDraft, {
    tasks: state.tasks,
    rewardEntries: state.rewardEntries,
    settings: getSettings()
  });
}

function showAssistantAddConfirmation() {
  const analysis = currentAssistantAnalysis();
  const items = analysis.proposedAction?.items || [];
  if (items.length === 0) {
    showToast('Tidak ada tugas baru yang siap disimpan.', 'warn');
    return;
  }
  const unit = getSettings().rewardUnit;
  openModal(`
    <div class="modal-header">
      <div>
        <h2 class="modal-title">Konfirmasi Penambahan Tugas</h2>
        <p class="modal-subtitle">Perubahan penting ini belum dijalankan.</p>
      </div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="Tutup">${ICONS.close}</button>
    </div>
    <div class="modal-body">
      <div class="modal-info-box">
        <strong>${items.length} tugas</strong> akan disimpan sebagai <strong>Pending</strong>.<br />
        ${items.map((item) => `${escapeHtml(PLATFORMS[item.platformId].name)} · ${escapeHtml(item.actionType === 'follow' ? 'Follow' : 'Like')} · ${escapeHtml(formatReward(item.estimatedReward, item.rewardUnit || unit))}`).join('<br />')}
      </div>
      <div class="safety-strip">
        ${ICONS.shield}
        <div>Task Manager tidak melakukan Like/Follow. Anda tetap membuka tautan resmi, bertindak manual, dan mengisi bukti valid.</div>
      </div>
      <label class="check-card">
        <input type="checkbox" id="confirm-assistant-add-checkbox" />
        <span class="check-card-label">Saya sudah meninjau usulan ini dan setuju menyimpannya sebagai tugas Pending.</span>
      </label>
      <div id="modal-error-slot"></div>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-secondary" data-action="close-modal">Batal</button>
      <button type="button" class="btn btn-success" data-action="confirm-assistant-add">
        ${ICONS.check}
        <span>Simpan Tugas Pending</span>
      </button>
    </div>
  `);
}

function showConfirmModal({ title, description, confirmLabel, confirmClass = 'btn-danger-soft', onConfirmAction, payload = '' }) {
  openModal(`
    <div class="modal-header">
      <div>
        <h2 class="modal-title">${escapeHtml(title)}</h2>
      </div>
      <button type="button" class="icon-btn" data-action="close-modal" aria-label="Tutup">${ICONS.close}</button>
    </div>
    <div class="modal-body">
      <p style="font-size:14px; color:var(--ink-secondary); line-height:1.55;">${escapeHtml(description)}</p>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-secondary" data-action="close-modal">Batal</button>
      <button type="button" class="btn ${confirmClass}" data-action="${escapeHtml(onConfirmAction)}" data-payload="${escapeHtml(payload)}">
        ${escapeHtml(confirmLabel)}
      </button>
    </div>
  `);
}

function showModalError(message) {
  const slot = document.getElementById('modal-error-slot');
  if (slot) {
    slot.innerHTML = `<div class="form-error" role="alert">${escapeHtml(message)}</div>`;
    slot.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

/**
 * Kompresi gambar screenshot ringan via canvas agar ramah penyimpanan Android.
 */
function compressImageFile(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        if (!img.width || !img.height) { resolve(null); return; }
        const maxW = 480;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(null); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.onerror = () => resolve(null);
      img.src = reader.result;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

/* =====================================================================
   Event Delegation & Listeners
   ===================================================================== */

function handleGlobalClick(e) {
  const navBtn = e.target.closest('[data-nav]');
  if (navBtn) {
    e.preventDefault();
    setView(navBtn.getAttribute('data-nav'));
    return;
  }

  const pfFilterBtn = e.target.closest('[data-filter-platform]');
  if (pfFilterBtn) {
    appState.filters.platform = pfFilterBtn.getAttribute('data-filter-platform');
    renderApp();
    return;
  }

  const histFilterBtn = e.target.closest('[data-filter-history]');
  if (histFilterBtn) {
    appState.historyFilter = histFilterBtn.getAttribute('data-filter-history');
    renderApp();
    return;
  }

  const proofTabBtn = e.target.closest('[data-proof-type]');
  if (proofTabBtn) {
    const type = proofTabBtn.getAttribute('data-proof-type');
    appState.verifyProofState.type = type;
    document.querySelectorAll('.proof-tab').forEach((b) => b.classList.toggle('active', b === proofTabBtn));
    const container = document.getElementById('proof-input-container');
    if (container) container.innerHTML = renderVerifyProofInputs(type);
    return;
  }

  const actionBtn = e.target.closest('[data-action]');
  if (!actionBtn) return;

  const action = actionBtn.getAttribute('data-action');
  const taskId = actionBtn.getAttribute('data-task-id');
  const payload = actionBtn.getAttribute('data-payload');

  switch (action) {
    case 'close-modal':
      closeModal();
      break;

    case 'filter-platform-nav':
      appState.filters.platform = actionBtn.getAttribute('data-platform') || 'all';
      appState.filters.status = 'all';
      setView('tasks');
      break;

    case 'reset-filters':
      appState.filters = { platform: 'all', status: 'all', action: 'all', search: '', sort: 'newest' };
      renderApp();
      break;

    case 'copy-url': {
      const url = actionBtn.getAttribute('data-url');
      if (navigator.clipboard && url) {
        navigator.clipboard.writeText(url)
          .then(() => showToast('Tautan bersih disalin ke clipboard.', 'success'))
          .catch(() => showToast('Gagal menyalin otomatis. Tekan lama URL untuk menyalin.', 'warn'));
      } else {
        showToast('Salin tautan secara manual dari kartu tugas.', 'info');
      }
      break;
    }

    case 'open-start-modal':
      showStartTaskModal(taskId);
      break;

    case 'confirm-start-task': {
      const checked = document.getElementById('confirm-open-checkbox')?.checked;
      if (!checked) {
        showModalError('Harap centang konfirmasi tindakan manual terlebih dahulu.');
        return;
      }
      const task = getTaskById(taskId);
      if (!task) return;
      const res = startTaskWithConfirmation(taskId, { confirmedManual: checked });
      if (!res.ok) {
        showModalError(res.error);
        return;
      }
      window.open(task.normalizedUrl, '_blank', 'noopener,noreferrer');
      closeModal();
      renderApp();
      showToast('Status berubah ke In Progress. Selesaikan manual lalu verifikasi bukti.', 'info');
      break;
    }

    case 'open-verify-modal':
      showVerifyModal(taskId);
      break;

    case 'submit-verify-task': {
      const confirmedManual = Boolean(document.getElementById('confirm-done-checkbox')?.checked);
      const rewardVal = document.getElementById('verify-reward-input')?.value;
      const { type, fileName, mime, sizeKb, previewDataUrl } = appState.verifyProofState;
      let proofReference = '';

      if (type === 'screenshot') {
        proofReference = fileName;
      } else {
        proofReference = document.getElementById('proof-input-ref')?.value || '';
      }

      const res = completeTaskWithProof(taskId, {
        confirmedManual,
        proofType: type,
        proofReference,
        proofMime: mime,
        proofSizeKb: sizeKb,
        previewDataUrl,
        actualReward: rewardVal
      });

      if (!res.ok) {
        showModalError(res.error);
        return;
      }

      closeModal();
      renderApp();
      if (res.warning) {
        showToast(res.warning, 'warn');
      } else {
        showToast('Tugas terverifikasi! Reward berhasil dicatat.', 'success');
      }
      break;
    }

    case 'open-proof-modal':
      showProofModal(taskId);
      break;

    case 'reopen-task': {
      const res = reopenTask(taskId);
      if (res.ok) {
        renderApp();
        showToast('Tugas dibuka ulang ke In Progress. Reward dikoreksi.', 'info');
      } else {
        showToast(res.error, 'error');
      }
      break;
    }

    case 'open-edit-modal':
      showEditModal(taskId);
      break;

    case 'submit-edit-task': {
      const title = document.getElementById('edit-title')?.value || '';
      const actionType = document.getElementById('edit-action')?.value || 'like';
      const estimatedReward = document.getElementById('edit-reward')?.value || 0;
      const notes = document.getElementById('edit-notes')?.value || '';
      const res = updateTaskDetails(taskId, { title, actionType, estimatedReward, notes });
      if (!res.ok) {
        showModalError(res.error);
        return;
      }
      closeModal();
      renderApp();
      showToast('Perubahan tugas disimpan.', 'success');
      break;
    }

    case 'open-delete-modal': {
      const t = getTaskById(taskId);
      if (!t) return;
      showConfirmModal({
        title: 'Hapus Tugas Ini?',
        description: `Tugas "${t.title}" akan dihapus dari daftar. Catatan riwayat penghapusan tetap tersimpan.`,
        confirmLabel: 'Ya, Hapus',
        onConfirmAction: 'confirm-delete-task',
        payload: t.id
      });
      break;
    }

    case 'confirm-delete-task': {
      const res = deleteTask(payload);
      if (!res.ok) {
        showToast(res.error, 'error');
        break;
      }
      closeModal();
      renderApp();
      showToast('Tugas dihapus.', 'info');
      break;
    }

    case 'analyze-links': {
      const text = document.getElementById('bulk-url-input')?.value || '';
      appState.parserDraft = text;
      const settings = getSettings();
      const results = parseBulkTaskText(text, {
        existingTasks: getTasks(),
        defaultLikeReward: settings.defaultLikeReward,
        defaultFollowReward: settings.defaultFollowReward
      });
      appState.parsedResults = results;
      renderApp();
      if (results.length === 0) {
        showToast('Tidak ditemukan tautan. Tempel minimal 1 tautan http/https.', 'warn');
      } else {
        const valid = results.filter((r) => r.valid && !r.isDuplicate).length;
        showToast(`${results.length} tautan dianalisis (${valid} siap disimpan).`, 'success');
      }
      break;
    }

    case 'fill-demo-links': {
      const demo = [
        'Tugas YouTube: https://youtu.be/aqz-KE-bpKQ?si=abc123',
        'Reels IG: https://www.instagram.com/reel/C8x123Demo/?igsh=xyz',
        'Akun TikTok: https://www.tiktok.com/@kreatorcontoh',
        'Profil Threads: https://www.threads.net/@contohakun'
      ].join('\n');
      appState.parserDraft = demo;
      const settings = getSettings();
      appState.parsedResults = parseBulkTaskText(demo, {
        existingTasks: getTasks(),
        defaultLikeReward: settings.defaultLikeReward,
        defaultFollowReward: settings.defaultFollowReward
      });
      renderApp();
      showToast('Contoh tautan 4 platform berhasil dianalisis.', 'info');
      break;
    }

    case 'clear-parser':
      appState.parserDraft = '';
      appState.parsedResults = [];
      renderApp();
      break;

    case 'remove-parsed': {
      const idx = Number(actionBtn.getAttribute('data-index'));
      if (!Number.isNaN(idx)) {
        appState.parsedResults.splice(idx, 1);
        renderApp();
      }
      break;
    }

    case 'save-parsed-tasks': {
      const toSave = appState.parsedResults.filter((r) => r.valid && !r.isDuplicate);
      if (toSave.length === 0) {
        showToast('Tidak ada tautan baru yang valid untuk disimpan.', 'warn');
        return;
      }
      const res = addTasks(toSave);
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      appState.parserDraft = '';
      appState.parsedResults = [];
      appState.filters.platform = 'all';
      appState.filters.status = 'all';
      setView('tasks');
      showToast(`${res.added.length} tugas baru disimpan sebagai Pending.`, 'success');
      break;
    }


    case 'assistant-example': {
      const idx = Number(actionBtn.getAttribute('data-index'));
      if (TASK_MANAGER_EXAMPLES[idx]) {
        appState.assistantDraft = TASK_MANAGER_EXAMPLES[idx];
        appState.assistantAnalyzed = true;
        renderApp();
      }
      break;
    }

    case 'analyze-assistant': {
      appState.assistantDraft = document.getElementById('assistant-instruction')?.value || '';
      appState.assistantAnalyzed = true;
      renderApp();
      const analysis = currentAssistantAnalysis();
      if (!analysis.instruction) {
        showToast('Tulis instruksi atau pilih contoh terlebih dahulu.', 'warn');
      } else if (analysis.requiresConfirmation) {
        showToast('Usulan tugas siap ditinjau. Belum ada data yang diubah.', 'info');
      } else {
        showToast('Antrean dan rekomendasi berhasil disusun secara lokal.', 'success');
      }
      break;
    }

    case 'clear-assistant':
      appState.assistantDraft = '';
      appState.assistantAnalyzed = false;
      renderApp();
      break;

    case 'open-assistant-add-confirmation':
      showAssistantAddConfirmation();
      break;

    case 'confirm-assistant-add': {
      const checked = document.getElementById('confirm-assistant-add-checkbox')?.checked;
      if (!checked) {
        showModalError('Harap centang konfirmasi peninjauan terlebih dahulu.');
        return;
      }
      const analysis = currentAssistantAnalysis();
      const items = analysis.proposedAction?.items || [];
      if (items.length === 0) {
        showModalError('Usulan tugas sudah tidak tersedia atau seluruhnya duplikat.');
        return;
      }
      const res = addTasks(items);
      if (!res.ok) {
        showModalError(res.error);
        return;
      }
      appState.assistantDraft = '';
      appState.assistantAnalyzed = false;
      closeModal();
      appState.filters.platform = 'all';
      appState.filters.status = 'all';
      setView('tasks');
      showToast(`${res.added.length} tugas disimpan sebagai Pending. Kerjakan Like/Follow secara manual.`, 'success');
      break;
    }

    case 'export-backup': {
      const json = exportBackupJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `vboost-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('File backup JSON berhasil diunduh.', 'success');
      break;
    }

    case 'prompt-clear-sample':
      showConfirmModal({
        title: 'Hapus Semua Data Contoh?',
        description: 'Seluruh tugas bertanda "Contoh" beserta riwayat contohnya akan dihapus. Tugas asli yang Anda buat sendiri tidak tersentuh.',
        confirmLabel: 'Hapus Data Contoh',
        onConfirmAction: 'confirm-clear-sample'
      });
      break;

    case 'confirm-clear-sample': {
      const res = clearSampleData();
      if (!res.ok) {
        showToast(res.error, 'error');
        break;
      }
      closeModal();
      renderApp();
      showToast(`${res.removedCount} data contoh dihapus.`, 'info');
      break;
    }

    case 'restore-sample': {
      const res = restoreSampleData();
      if (!res.ok) {
        showToast(res.error, 'error');
        break;
      }
      renderApp();
      showToast('Data contoh dimuat ulang.', 'success');
      break;
    }

    case 'prompt-reset-all':
      showConfirmModal({
        title: 'Hapus Semua Data Lokal?',
        description: 'Semua tugas, bukti, catatan reward, dan riwayat di browser ini akan dihapus permanen. Pastikan Anda sudah mengunduh backup JSON.',
        confirmLabel: 'Ya, Reset Semua',
        onConfirmAction: 'confirm-reset-all'
      });
      break;

    case 'confirm-reset-all': {
      const res = resetAllData();
      if (!res.ok) {
        showToast(res.error, 'error');
        break;
      }
      closeModal();
      renderApp();
      showToast('Semua data lokal telah dibersihkan.', 'info');
      break;
    }
  }
}

function handleGlobalInput(e) {
  const target = e.target;

  if (target.id === 'task-search-input') {
    appState.filters.search = target.value;
    const caretPos = target.selectionStart;
    renderApp();
    const fresh = document.getElementById('task-search-input');
    if (fresh) {
      fresh.focus();
      fresh.setSelectionRange(caretPos, caretPos);
    }
    return;
  }

  if (target.id === 'bulk-url-input') {
    appState.parserDraft = target.value;
    return;
  }

  if (target.id === 'assistant-instruction') {
    appState.assistantDraft = target.value;
    return;
  }

  const parsedField = target.getAttribute('data-parsed-field');
  if (parsedField) {
    const idx = Number(target.getAttribute('data-index'));
    const item = appState.parsedResults[idx];
    if (item) {
      item[parsedField] = parsedField === 'estimatedReward' ? Number(target.value) || 0 : target.value;
    }
  }
}

async function handleGlobalChange(e) {
  const target = e.target;

  if (target.id === 'task-status-filter') {
    appState.filters.status = target.value;
    renderApp();
    return;
  }

  if (target.id === 'task-action-filter') {
    appState.filters.action = target.value;
    renderApp();
    return;
  }

  const parsedField = target.getAttribute('data-parsed-field');
  if (parsedField === 'actionType') {
    const idx = Number(target.getAttribute('data-index'));
    const item = appState.parsedResults[idx];
    if (item) {
      item.actionType = target.value;
      const settings = getSettings();
      item.estimatedReward = target.value === 'follow'
        ? settings.defaultFollowReward
        : settings.defaultLikeReward;
      renderApp();
    }
    return;
  }

  if (target.id === 'proof-file-input' && target.files && target.files[0]) {
    const file = target.files[0];
    const resetProofFile = () => {
      appState.verifyProofState = {
        ...appState.verifyProofState,
        type: 'screenshot',
        fileName: '',
        mime: null,
        sizeKb: null,
        previewDataUrl: null
      };
      const container = document.getElementById('proof-input-container');
      if (container) container.innerHTML = renderVerifyProofInputs('screenshot');
    };
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
      resetProofFile();
      showModalError('Harap pilih file gambar JPG, PNG, WebP, atau GIF yang valid.');
      return;
    }
    if (!file.size || file.size > 15 * 1024 * 1024) {
      resetProofFile();
      showModalError('Ukuran screenshot harus lebih dari 0 dan maksimal 15 MB.');
      return;
    }
    const previewDataUrl = await compressImageFile(file);
    if (!isSafeImageDataUrl(previewDataUrl)) {
      resetProofFile();
      showModalError('Screenshot tidak dapat dibaca sebagai gambar yang valid. Pilih file lain.');
      return;
    }
    appState.verifyProofState = {
      ...appState.verifyProofState,
      type: 'screenshot',
      fileName: file.name,
      mime: file.type,
      sizeKb: Math.round((file.size / 1024) * 10) / 10,
      previewDataUrl
    };
    const container = document.getElementById('proof-input-container');
    if (container) container.innerHTML = renderVerifyProofInputs('screenshot');
    return;
  }

  if (target.id === 'import-backup-input' && target.files && target.files[0]) {
    const file = target.files[0];
    try {
      const text = await file.text();
      const res = importBackupJson(text);
      if (res.ok) {
        renderApp();
        showToast(`Backup dipulihkan: ${res.count} tugas berhasil dimuat.`, 'success');
      } else {
        showToast(res.error, 'error');
      }
    } catch {
      showToast('Gagal membaca file backup.', 'error');
    }
    target.value = '';
  }
}

function handleGlobalSubmit(e) {
  if (e.target.id === 'settings-form') {
    e.preventDefault();
    const rewardUnit = document.getElementById('setting-unit')?.value || 'Poin';
    const defaultLikeReward = document.getElementById('setting-like-reward')?.value || 0;
    const defaultFollowReward = document.getElementById('setting-follow-reward')?.value || 0;
    const res = updateSettings({ rewardUnit, defaultLikeReward, defaultFollowReward });
    if (!res.ok) {
      showToast(res.error, 'error');
      return;
    }
    renderApp();
    showToast('Preferensi reward berhasil disimpan.', 'success');
  }
}

function boot() {
  initStorage();

  mainEl = document.getElementById('app-main');
  modalRootEl = document.getElementById('modal-root');
  toastRegionEl = document.getElementById('toast-region');

  // Sinkronisasi hash URL untuk tombol Back Android
  const initialHash = window.location.hash.replace('#', '');
  appState.view = VALID_VIEWS.includes(initialHash) ? initialHash : 'dashboard';

  document.addEventListener('click', handleGlobalClick);
  document.addEventListener('input', handleGlobalInput);
  document.addEventListener('change', handleGlobalChange);
  document.addEventListener('submit', handleGlobalSubmit);

  // Tutup modal jika menekan backdrop luar atau Escape
  modalRootEl.addEventListener('click', (e) => {
    if (e.target === modalRootEl) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalRootEl.hidden) closeModal();
  });

  window.addEventListener('hashchange', () => {
    const next = window.location.hash.replace('#', '');
    if (VALID_VIEWS.includes(next) && next !== appState.view) {
      setView(next, { pushHash: false });
    }
  });

  renderApp();
  const warning = getStorageWarning();
  if (warning) showToast(warning, 'warn');
}

document.addEventListener('DOMContentLoaded', boot);

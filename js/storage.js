/**
 * VBOOST AI ASSISTANT — Lapisan Penyimpanan Data Lokal (MVP)
 *
 * Struktur JSON mencerminkan skema relasional di database/schema.sql:
 * - settings       (preferensi tampilan & nilai reward default)
 * - tasks          (daftar tugas Like/Follow)
 * - rewardEntries  (buku besar reward aktual per tugas selesai)
 * - history        (audit trail riwayat perubahan status)
 *
 * PRINSIP KEAMANAN:
 * - Tidak pernah menyimpan password, OTP, session cookie, atau token login sosmed.
 * - Fungsi completeTask() menolak status 'completed' tanpa konfirmasi manual
 *   dan bukti yang valid.
 */

import {
  STORAGE_KEY,
  APP_VERSION,
  PLATFORMS,
  generateId,
  isSafeHttpUrl,
  formatReward,
  buildSampleSeed
} from './config.js';

const DEFAULT_SETTINGS = {
  rewardUnit: 'Poin',
  defaultLikeReward: 100,
  defaultFollowReward: 250,
  requireProof: true
};

function createEmptyState() {
  return {
    version: APP_VERSION,
    settings: { ...DEFAULT_SETTINGS },
    tasks: [],
    rewardEntries: [],
    history: []
  };
}

let state = createEmptyState();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (err) {
    console.error('Gagal menyimpan ke localStorage:', err);
    return {
      ok: false,
      error: 'Penyimpanan browser penuh. Hapus lampiran screenshot besar atau ekspor backup JSON.'
    };
  }
}

function addHistory({ taskId = null, taskTitle, platformId, eventType, fromStatus = null, toStatus = null, rewardDelta = null, summary }) {
  state.history.unshift({
    id: generateId(),
    taskId,
    taskTitle,
    platformId,
    eventType,
    fromStatus,
    toStatus,
    rewardDelta,
    summary,
    occurredAt: new Date().toISOString()
  });

  // Jaga ukuran riwayat agar tetap ringan di Android
  if (state.history.length > 500) {
    state.history = state.history.slice(0, 500);
  }
}

/**
 * Inisialisasi state dari localStorage atau muat data contoh pada kunjungan pertama.
 */
export function initStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = buildSampleSeed();
      state = {
        version: APP_VERSION,
        settings: { ...DEFAULT_SETTINGS },
        tasks: seed.tasks,
        rewardEntries: seed.rewardEntries,
        history: seed.history
      };
      persist();
      return state;
    }

    const parsed = JSON.parse(raw);
    state = {
      version: parsed.version || APP_VERSION,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      rewardEntries: Array.isArray(parsed.rewardEntries) ? parsed.rewardEntries : [],
      history: Array.isArray(parsed.history) ? parsed.history : []
    };
  } catch (err) {
    console.warn('Data lokal tidak terbaca, membuat state baru:', err);
    state = createEmptyState();
    persist();
  }
  return state;
}

export function getState() {
  return state;
}

export function getSettings() {
  return { ...state.settings };
}

export function updateSettings(patch) {
  const unit = ['Poin', 'Rp', 'Coin'].includes(patch.rewardUnit) ? patch.rewardUnit : state.settings.rewardUnit;
  const likeRw = Math.max(0, Number(patch.defaultLikeReward) || 0);
  const followRw = Math.max(0, Number(patch.defaultFollowReward) || 0);

  state.settings = {
    ...state.settings,
    rewardUnit: unit,
    defaultLikeReward: likeRw,
    defaultFollowReward: followRw,
    requireProof: true // Selalu wajib bukti valid demi integritas tugas
  };

  persist();
  return getSettings();
}

export function getTasks() {
  return state.tasks;
}

export function getTaskById(taskId) {
  return state.tasks.find((t) => t.id === taskId) || null;
}

export function hasDuplicateTask(normalizedUrl, actionType, excludeId = null) {
  return state.tasks.some(
    (t) =>
      t.id !== excludeId &&
      t.normalizedUrl.toLowerCase() === String(normalizedUrl).toLowerCase() &&
      t.actionType === actionType
  );
}

/**
 * Menambahkan 1 atau beberapa tugas baru hasil parser tautan.
 */
export function addTasks(items) {
  const added = [];
  const skipped = [];
  const now = new Date().toISOString();

  for (const item of items) {
    if (!item || !PLATFORMS[item.platformId] || !isSafeHttpUrl(item.normalizedUrl)) {
      skipped.push({ item, reason: 'Platform atau URL tidak valid.' });
      continue;
    }

    const actionType = item.actionType === 'follow' ? 'follow' : 'like';
    if (hasDuplicateTask(item.normalizedUrl, actionType)) {
      skipped.push({ item, reason: 'Tugas sudah tercatat (duplikat).' });
      continue;
    }

    const task = {
      id: generateId(),
      platformId: item.platformId,
      actionType,
      contentType: item.contentType || 'post',
      rawUrl: item.rawUrl || item.normalizedUrl,
      normalizedUrl: item.normalizedUrl,
      targetIdentifier: item.targetIdentifier || PLATFORMS[item.platformId].domain,
      title: String(item.title || `Tugas ${PLATFORMS[item.platformId].name}`).trim().slice(0, 180),
      notes: String(item.notes || '').trim().slice(0, 500),
      status: 'pending',
      estimatedReward: Math.max(0, Number(item.estimatedReward) || 0),
      actualReward: null,
      userConfirmedOpen: false,
      userConfirmedDone: false,
      proof: null,
      isSample: false,
      startedAt: null,
      completedAt: null,
      createdAt: now,
      updatedAt: now
    };

    state.tasks.unshift(task);
    addHistory({
      taskId: task.id,
      taskTitle: task.title,
      platformId: task.platformId,
      eventType: 'created',
      fromStatus: null,
      toStatus: 'pending',
      summary: `Tautan ${PLATFORMS[task.platformId].name} (${actionType.toUpperCase()}) ditambahkan dengan estimasi ${formatReward(task.estimatedReward, state.settings.rewardUnit)}.`
    });
    added.push(task);
  }

  if (added.length > 0) {
    const saveResult = persist();
    if (!saveResult.ok) return { ok: false, error: saveResult.error, added: [], skipped };
  }

  return { ok: true, added, skipped };
}

/**
 * Mengubah status Pending -> In Progress setelah pengguna mengonfirmasi pembukaan tautan resmi.
 */
export function startTaskWithConfirmation(taskId) {
  const task = getTaskById(taskId);
  if (!task) return { ok: false, error: 'Tugas tidak ditemukan.' };
  if (task.status === 'completed') return { ok: false, error: 'Tugas ini sudah selesai terverifikasi.' };

  const prev = task.status;
  const now = new Date().toISOString();
  task.status = 'in_progress';
  task.userConfirmedOpen = true;
  task.startedAt = task.startedAt || now;
  task.updatedAt = now;

  if (prev !== 'in_progress') {
    addHistory({
      taskId: task.id,
      taskTitle: task.title,
      platformId: task.platformId,
      eventType: 'started',
      fromStatus: prev,
      toStatus: 'in_progress',
      summary: `Pengguna mengonfirmasi membuka tautan resmi ${PLATFORMS[task.platformId].name} untuk tindakan ${task.actionType.toUpperCase()} manual.`
    });
  }

  persist();
  return { ok: true, task };
}

/**
 * Menyelesaikan tugas (Completed) DENGAN validasi wajib:
 * 1. Konfirmasi manual pengguna dicentang.
 * 2. Bukti valid tersedia (catatan >= 5 karakter, URL bukti aman, atau file screenshot).
 */
export function completeTaskWithProof(taskId, { confirmedManual, proofType, proofReference, proofMime = null, proofSizeKb = null, previewDataUrl = null, actualReward }) {
  const task = getTaskById(taskId);
  if (!task) return { ok: false, error: 'Tugas tidak ditemukan.' };

  if (!confirmedManual) {
    return {
      ok: false,
      error: 'Harap centang konfirmasi bahwa Anda telah melakukan tindakan secara manual di aplikasi/situs resmi.'
    };
  }

  const cleanType = ['note', 'url', 'screenshot'].includes(proofType) ? proofType : 'note';
  const cleanRef = String(proofReference || '').trim();

  if (cleanType === 'note' && cleanRef.length < 5) {
    return {
      ok: false,
      error: 'Catatan bukti wajib diisi minimal 5 karakter (contoh: "Sudah Like via aplikasi YouTube pukul 10.15").'
    };
  }

  if (cleanType === 'url' && !isSafeHttpUrl(cleanRef)) {
    return {
      ok: false,
      error: 'Tautan bukti harus berupa URL valid yang diawali https:// atau http://.'
    };
  }

  if (cleanType === 'screenshot' && !cleanRef) {
    return {
      ok: false,
      error: 'Silakan pilih file tangkapan layar (gambar) sebagai bukti verifikasi.'
    };
  }

  const finalReward = Math.max(0, Number(actualReward));
  if (Number.isNaN(finalReward)) {
    return { ok: false, error: 'Nominal reward tidak valid.' };
  }

  const prev = task.status;
  const now = new Date().toISOString();

  task.status = 'completed';
  task.userConfirmedOpen = true;
  task.userConfirmedDone = true;
  task.actualReward = finalReward;
  task.startedAt = task.startedAt || now;
  task.completedAt = now;
  task.updatedAt = now;
  task.proof = {
    id: generateId(),
    type: cleanType,
    reference: cleanRef,
    mime: proofMime,
    sizeKb: proofSizeKb,
    previewDataUrl: previewDataUrl || null,
    verifiedAt: now
  };

  // Pastikan 1 tugas hanya memiliki 1 catatan reward di buku besar
  state.rewardEntries = state.rewardEntries.filter((r) => r.taskId !== task.id);
  state.rewardEntries.unshift({
    id: generateId(),
    taskId: task.id,
    platformId: task.platformId,
    actionType: task.actionType,
    amount: finalReward,
    rewardUnit: state.settings.rewardUnit,
    recordedAt: now
  });

  const proofLabel = cleanType === 'url'
    ? 'tautan bukti'
    : cleanType === 'screenshot'
      ? `screenshot (${cleanRef})`
      : 'catatan verifikasi';

  addHistory({
    taskId: task.id,
    taskTitle: task.title,
    platformId: task.platformId,
    eventType: 'completed',
    fromStatus: prev,
    toStatus: 'completed',
    rewardDelta: finalReward,
    summary: `Diselesaikan & diverifikasi manual dengan ${proofLabel}. Reward tercatat: +${formatReward(finalReward, state.settings.rewardUnit)}.`
  });

  const saved = persist();
  if (!saved.ok) {
    // Rollback preview gambar jika kuota penuh, namun tetap simpan metadata nama file
    if (task.proof.previewDataUrl) {
      task.proof.previewDataUrl = null;
      const retry = persist();
      if (!retry.ok) return { ok: false, error: retry.error };
      return {
        ok: true,
        task,
        warning: 'Tugas terverifikasi, namun pratinjau gambar tidak disimpan karena memori browser penuh (metadata file tetap tercatat).'
      };
    }
    return { ok: false, error: saved.error };
  }

  return { ok: true, task };
}

/**
 * Mengembalikan tugas Completed ke In Progress bila pengguna ingin mengoreksi bukti/reward.
 */
export function reopenTask(taskId) {
  const task = getTaskById(taskId);
  if (!task) return { ok: false, error: 'Tugas tidak ditemukan.' };
  const prev = task.status;
  if (prev !== 'completed') return { ok: false, error: 'Hanya tugas Completed yang dapat dibuka ulang.' };

  const prevReward = task.actualReward || 0;
  task.status = 'in_progress';
  task.userConfirmedDone = false;
  task.actualReward = null;
  task.completedAt = null;
  task.proof = null;
  task.updatedAt = new Date().toISOString();

  state.rewardEntries = state.rewardEntries.filter((r) => r.taskId !== task.id);

  addHistory({
    taskId: task.id,
    taskTitle: task.title,
    platformId: task.platformId,
    eventType: 'reopened',
    fromStatus: prev,
    toStatus: 'in_progress',
    rewardDelta: prevReward > 0 ? -prevReward : 0,
    summary: `Tugas dibuka kembali untuk verifikasi ulang. Reward ${formatReward(prevReward, state.settings.rewardUnit)} dikoreksi dari buku besar.`
  });

  persist();
  return { ok: true, task };
}

/**
 * Mengedit judul, jenis aksi, catatan, dan estimasi reward sebuah tugas.
 */
export function updateTaskDetails(taskId, patch) {
  const task = getTaskById(taskId);
  if (!task) return { ok: false, error: 'Tugas tidak ditemukan.' };

  const nextAction = patch.actionType === 'follow' ? 'follow' : 'like';
  if (hasDuplicateTask(task.normalizedUrl, nextAction, task.id)) {
    return { ok: false, error: `Tugas dengan tautan ini dan aksi ${nextAction.toUpperCase()} sudah ada.` };
  }

  task.title = String(patch.title || task.title).trim().slice(0, 180);
  task.actionType = nextAction;
  task.estimatedReward = Math.max(0, Number(patch.estimatedReward) || 0);
  task.notes = String(patch.notes ?? task.notes).trim().slice(0, 500);
  task.updatedAt = new Date().toISOString();

  addHistory({
    taskId: task.id,
    taskTitle: task.title,
    platformId: task.platformId,
    eventType: 'edited',
    summary: `Detail tugas diperbarui (${nextAction.toUpperCase()}, estimasi ${formatReward(task.estimatedReward, state.settings.rewardUnit)}).`
  });

  persist();
  return { ok: true, task };
}

export function deleteTask(taskId) {
  const idx = state.tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) return { ok: false, error: 'Tugas tidak ditemukan.' };

  const [removed] = state.tasks.splice(idx, 1);
  state.rewardEntries = state.rewardEntries.filter((r) => r.taskId !== removed.id);

  addHistory({
    taskId: null,
    taskTitle: removed.title,
    platformId: removed.platformId,
    eventType: 'deleted',
    fromStatus: removed.status,
    toStatus: null,
    summary: 'Tugas dihapus dari daftar oleh pengguna.'
  });

  persist();
  return { ok: true, removed };
}

export function hasSampleData() {
  return state.tasks.some((t) => t.isSample);
}

export function clearSampleData() {
  const sampleIds = new Set(state.tasks.filter((t) => t.isSample).map((t) => t.id));
  state.tasks = state.tasks.filter((t) => !t.isSample);
  state.rewardEntries = state.rewardEntries.filter((r) => !sampleIds.has(r.taskId));
  state.history = state.history.filter((h) => !sampleIds.has(h.taskId));
  persist();
  return { ok: true, removedCount: sampleIds.size };
}

export function resetAllData() {
  state = {
    version: APP_VERSION,
    settings: { ...state.settings },
    tasks: [],
    rewardEntries: [],
    history: []
  };
  persist();
  return { ok: true };
}

export function restoreSampleData() {
  const seed = buildSampleSeed();
  state.tasks = [...seed.tasks, ...state.tasks.filter((t) => !t.isSample)];
  const sampleIds = new Set(seed.tasks.map((t) => t.id));
  state.rewardEntries = [...seed.rewardEntries, ...state.rewardEntries.filter((r) => !sampleIds.has(r.taskId))];
  state.history = [...seed.history, ...state.history.filter((h) => !sampleIds.has(h.taskId))];
  persist();
  return { ok: true };
}

/**
 * Menghitung statistik ringkas untuk Dashboard & halaman Statistik.
 */
export function computeStats() {
  const total = state.tasks.length;
  const pending = state.tasks.filter((t) => t.status === 'pending').length;
  const inProgress = state.tasks.filter((t) => t.status === 'in_progress').length;
  const completed = state.tasks.filter((t) => t.status === 'completed').length;

  const earnedReward = state.rewardEntries.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const potentialReward = state.tasks
    .filter((t) => t.status !== 'completed')
    .reduce((sum, t) => sum + (Number(t.estimatedReward) || 0), 0);
  const totalEstimated = state.tasks.reduce((sum, t) => sum + (Number(t.estimatedReward) || 0), 0);

  const likeCount = state.tasks.filter((t) => t.actionType === 'like').length;
  const followCount = state.tasks.filter((t) => t.actionType === 'follow').length;

  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  const byPlatform = Object.keys(PLATFORMS).map((pfId) => {
    const pfTasks = state.tasks.filter((t) => t.platformId === pfId);
    const pfEarned = state.rewardEntries
      .filter((r) => r.platformId === pfId)
      .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    return {
      platformId: pfId,
      name: PLATFORMS[pfId].name,
      color: PLATFORMS[pfId].color,
      iconClass: PLATFORMS[pfId].iconClass,
      total: pfTasks.length,
      pending: pfTasks.filter((t) => t.status === 'pending').length,
      inProgress: pfTasks.filter((t) => t.status === 'in_progress').length,
      completed: pfTasks.filter((t) => t.status === 'completed').length,
      earnedReward: pfEarned
    };
  });

  // Tren penyelesaian 7 hari terakhir
  const last7Days = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = 6; i >= 0; i--) {
    const dayStart = new Date(today);
    dayStart.setDate(today.getDate() - i);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayStart.getDate() + 1);

    const dayRewards = state.rewardEntries.filter((r) => {
      const t = new Date(r.recordedAt).getTime();
      return t >= dayStart.getTime() && t < dayEnd.getTime();
    });

    last7Days.push({
      label: new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(dayStart).replace('.', ''),
      dateLabel: new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short' }).format(dayStart),
      completedCount: dayRewards.length,
      rewardSum: dayRewards.reduce((s, r) => s + (Number(r.amount) || 0), 0)
    });
  }

  return {
    total,
    pending,
    inProgress,
    completed,
    earnedReward,
    potentialReward,
    totalEstimated,
    likeCount,
    followCount,
    completionRate,
    byPlatform,
    last7Days
  };
}

/**
 * Ekspor seluruh database lokal menjadi string JSON terformat.
 */
export function exportBackupJson() {
  const payload = {
    app: 'VBOOST AI ASSISTANT',
    schemaVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    data: state
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Impor backup JSON dengan validasi struktur yang aman.
 */
export function importBackupJson(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'File JSON rusak atau tidak dapat dibaca.' };
  }

  const source = parsed && parsed.data ? parsed.data : parsed;
  if (!source || !Array.isArray(source.tasks)) {
    return { ok: false, error: 'Format file backup tidak sesuai dengan VBOOST AI ASSISTANT.' };
  }

  const cleanTasks = source.tasks.filter(
    (t) => t && PLATFORMS[t.platformId] && isSafeHttpUrl(t.normalizedUrl)
  );
  const validIds = new Set(cleanTasks.map((t) => t.id));
  const cleanRewards = Array.isArray(source.rewardEntries)
    ? source.rewardEntries.filter((r) => r && validIds.has(r.taskId))
    : [];
  const cleanHistory = Array.isArray(source.history) ? source.history : [];

  state = {
    version: APP_VERSION,
    settings: { ...DEFAULT_SETTINGS, ...(source.settings || {}), requireProof: true },
    tasks: cleanTasks,
    rewardEntries: cleanRewards,
    history: cleanHistory
  };

  addHistory({
    taskId: null,
    taskTitle: 'Backup JSON Dipulihkan',
    platformId: 'youtube',
    eventType: 'backup_imported',
    summary: `Memulihkan ${cleanTasks.length} tugas dan ${cleanRewards.length} catatan reward dari file backup.`
  });

  const saved = persist();
  if (!saved.ok) return saved;
  return { ok: true, count: cleanTasks.length };
}

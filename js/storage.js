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
 * - Fungsi completeTaskWithProof() hanya menerima tugas In Progress yang
 *   sudah dikonfirmasi dibuka, dikonfirmasi selesai secara manual, dan
 *   dilengkapi bukti yang valid.
 * - Setiap mutasi bersifat transaksional: bila localStorage gagal ditulis,
 *   state di memori dikembalikan ke kondisi sebelum perubahan.
 * - Data lokal yang rusak disalin ke key cadangan sebelum key utama ditimpa.
 */

import {
  STORAGE_KEY,
  APP_VERSION,
  PLATFORMS,
  REWARD_UNITS,
  VALID_ACTIONS,
  VALID_CONTENT_TYPES,
  generateId,
  isSafeHttpUrl,
  formatReward,
  buildSampleSeed
} from './config.js';
import { getCanonicalTaskKey, parseTaskUrl } from './linkParser.js';
import {
  DEFAULT_SETTINGS,
  validateBackupPayload,
  validateProof,
  validateSettings,
  validateState
} from './dataValidation.js';

export const CORRUPT_BACKUP_KEY = `${STORAGE_KEY}_corrupt_backup`;
const MAX_BACKUP_TEXT_LENGTH = 12_000_000;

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
let storageWarning = null;
let corruptRawPending = null;
let corruptBackupSaved = false;

function cloneState(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function storageError(error) {
  return {
    ok: false,
    error: error || 'Penyimpanan browser penuh atau tidak tersedia. Perubahan dibatalkan agar data lama tidak hilang. Ekspor backup JSON atau hapus screenshot besar lalu coba lagi.'
  };
}

function preserveCorruptRaw() {
  if (!corruptRawPending || corruptBackupSaved) return { ok: true };
  try {
    const existing = localStorage.getItem(CORRUPT_BACKUP_KEY);
    if (existing === corruptRawPending) {
      corruptBackupSaved = true;
      return { ok: true, backupKey: CORRUPT_BACKUP_KEY };
    }
    const backupKey = existing
      ? `${CORRUPT_BACKUP_KEY}_${new Date().toISOString().replace(/[:.]/g, '-')}`
      : CORRUPT_BACKUP_KEY;
    localStorage.setItem(backupKey, corruptRawPending);
    if (localStorage.getItem(backupKey) !== corruptRawPending) {
      return storageError('Data lokal rusak belum dapat disalin ke cadangan, jadi data utama tidak ditimpa.');
    }
    corruptBackupSaved = true;
    return { ok: true, backupKey };
  } catch {
    return storageError('Data lokal rusak belum dapat disalin ke cadangan, jadi data utama tidak ditimpa. Periksa ruang penyimpanan browser lalu coba lagi.');
  }
}

function persist(candidate = state) {
  const preserved = preserveCorruptRaw();
  if (!preserved.ok) return preserved;

  let previousRaw = null;
  try {
    previousRaw = localStorage.getItem(STORAGE_KEY);
  } catch {
    previousRaw = null;
  }

  try {
    const serialized = JSON.stringify(candidate);
    localStorage.setItem(STORAGE_KEY, serialized);
    if (localStorage.getItem(STORAGE_KEY) !== serialized) {
      throw new Error('Verifikasi penulisan localStorage gagal.');
    }
    corruptRawPending = null;
    corruptBackupSaved = false;
    return { ok: true };
  } catch (err) {
    console.error('Gagal menyimpan ke localStorage:', err);
    // Upaya terbaik untuk mengembalikan isi key utama bila penulisan
    // terverifikasi tidak sama. Kegagalan pemulihan tidak disembunyikan
    // sebagai keberhasilan; pemanggil tetap menerima status gagal.
    if (previousRaw !== null) {
      try {
        if (localStorage.getItem(STORAGE_KEY) !== previousRaw) {
          localStorage.setItem(STORAGE_KEY, previousRaw);
        }
      } catch {
        // State di memori tetap di-rollback oleh transact().
      }
    }
    return storageError();
  }
}

/**
 * Menjalankan mutasi sebagai transaksi. Mutator harus mengembalikan
 * { ok: true, ... } atau { ok: false, error }.
 */
function transact(mutator) {
  const snapshot = cloneState(state);
  let result;
  try {
    result = mutator();
  } catch (err) {
    state = snapshot;
    console.error('Mutasi data gagal:', err);
    return { ok: false, error: 'Perubahan data gagal diproses dan telah dibatalkan.' };
  }

  if (!result?.ok) {
    state = snapshot;
    return result || { ok: false, error: 'Perubahan data gagal diproses dan telah dibatalkan.' };
  }

  const saved = persist(state);
  if (!saved.ok) {
    state = snapshot;
    return saved;
  }
  return result;
}

function addHistory({
  taskId = null,
  taskTitle,
  platformId,
  eventType,
  fromStatus = null,
  toStatus = null,
  rewardDelta = null,
  rewardUnit = null,
  summary
}) {
  state.history.unshift({
    id: generateId(),
    taskId,
    taskTitle,
    platformId,
    eventType,
    fromStatus,
    toStatus,
    rewardDelta,
    rewardUnit,
    summary,
    occurredAt: new Date().toISOString()
  });

  if (state.history.length > 500) {
    state.history = state.history.slice(0, 500);
  }
}

function validatedSeedState() {
  const seed = buildSampleSeed();
  const result = validateState({
    version: APP_VERSION,
    settings: { ...DEFAULT_SETTINGS },
    tasks: seed.tasks,
    rewardEntries: seed.rewardEntries,
    history: seed.history
  });
  return result.ok ? result.state : createEmptyState();
}

/**
 * Inisialisasi state dari localStorage atau muat data contoh pada kunjungan pertama.
 * Data yang rusak tidak langsung ditimpa: isi mentahnya dipertahankan dan
 * disalin ke key cadangan sebelum perubahan berikutnya boleh menulis key utama.
 */
export function initStorage() {
  storageWarning = null;
  corruptRawPending = null;
  corruptBackupSaved = false;

  let raw;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (err) {
    console.warn('localStorage tidak dapat dibaca:', err);
    state = createEmptyState();
    storageWarning = 'Penyimpanan browser tidak dapat dibaca. Data lama tidak diubah; perubahan mungkin tidak dapat disimpan.';
    return state;
  }

  if (!raw) {
    state = validatedSeedState();
    const saved = persist(state);
    if (!saved.ok) storageWarning = saved.error;
    return state;
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  const result = parsed ? validateState(parsed) : { ok: false, error: 'JSON data lokal rusak.' };

  if (!result.ok) {
    corruptRawPending = raw;
    state = createEmptyState();
    const preserved = preserveCorruptRaw();
    storageWarning = preserved.ok
      ? `Data lokal lama tidak valid (${result.error}) Isi mentahnya sudah disalin ke cadangan browser dan belum ditimpa. Anda dapat mengimpor backup JSON yang valid.`
      : `Data lokal lama tidak valid (${result.error}) ${preserved.error}`;
    return state;
  }

  state = result.state;
  // Simpan hasil normalisasi/migrasi ringan, misalnya rewardUnit tugas lama
  // dan URL kanonis. Bila gagal, data lama di key utama tetap dipertahankan.
  if (JSON.stringify(state) !== raw) {
    const saved = persist(state);
    if (!saved.ok) storageWarning = saved.error;
  }
  return state;
}

export function getStorageWarning() {
  return storageWarning;
}

export function getState() {
  return state;
}

export function getSettings() {
  return { ...state.settings };
}

function parseRewardInput(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

export function updateSettings(patch = {}) {
  const candidate = { ...state.settings };
  if ('rewardUnit' in patch) candidate.rewardUnit = patch.rewardUnit;
  for (const field of ['defaultLikeReward', 'defaultFollowReward']) {
    if (field in patch) {
      const parsed = parseRewardInput(patch[field]);
      if (parsed === null) {
        return { ok: false, error: 'Reward default harus berupa angka yang tidak negatif.' };
      }
      candidate[field] = parsed;
    }
  }
  const validated = validateSettings(candidate);
  if (!validated.ok) return validated;

  return transact(() => {
    state.settings = validated.settings;
    return { ok: true, settings: getSettings() };
  });
}

export function getTasks() {
  return state.tasks;
}

export function getTaskById(taskId) {
  return state.tasks.find((t) => t.id === taskId) || null;
}

export function hasDuplicateTask(normalizedUrl, actionType, excludeId = null) {
  const canonicalKey = getCanonicalTaskKey(normalizedUrl);
  if (!canonicalKey || !VALID_ACTIONS.includes(actionType)) return false;
  return state.tasks.some(
    (t) => t.id !== excludeId
      && t.actionType === actionType
      && getCanonicalTaskKey(t.normalizedUrl) === canonicalKey
  );
}

/**
 * Menambahkan 1 atau beberapa tugas baru hasil parser tautan.
 */
export function addTasks(items) {
  if (!Array.isArray(items)) return { ok: false, error: 'Daftar tugas tidak valid.', added: [], skipped: [] };

  const prepared = [];
  const skipped = [];
  const batchKeys = new Set();

  for (const item of items) {
    const parsed = item && isSafeHttpUrl(item.normalizedUrl)
      ? parseTaskUrl(item.normalizedUrl)
      : { valid: false };
    const rawParsed = item && isSafeHttpUrl(item.rawUrl || item.normalizedUrl)
      ? parseTaskUrl(item.rawUrl || item.normalizedUrl)
      : { valid: false };
    const actionType = item?.actionType;
    const estimatedReward = parseRewardInput(item?.estimatedReward ?? 0);
    const rewardUnit = item?.rewardUnit || state.settings.rewardUnit;

    if (!item || !PLATFORMS[item.platformId] || !parsed.valid || !rawParsed.valid
      || parsed.platformId !== item.platformId || rawParsed.canonicalKey !== parsed.canonicalKey
      || !VALID_ACTIONS.includes(actionType)
      || !VALID_CONTENT_TYPES.includes(item.contentType || parsed.contentType)
      || estimatedReward === null || !REWARD_UNITS.includes(rewardUnit)) {
      skipped.push({ item, reason: 'Platform, URL, tindakan, atau reward tidak valid.' });
      continue;
    }

    const duplicateKey = `${parsed.canonicalKey}::${actionType}`;
    if (batchKeys.has(duplicateKey) || hasDuplicateTask(parsed.normalizedUrl, actionType)) {
      skipped.push({ item, reason: 'Tugas sudah tercatat (duplikat ekuivalen).' });
      continue;
    }
    batchKeys.add(duplicateKey);
    prepared.push({ item, parsed, actionType, estimatedReward, rewardUnit });
  }

  if (prepared.length === 0) return { ok: true, added: [], skipped };

  return transact(() => {
    const added = [];
    const now = new Date().toISOString();
    for (const { item, parsed, actionType, estimatedReward, rewardUnit } of prepared) {
      const task = {
        id: generateId(),
        platformId: item.platformId,
        actionType,
        contentType: item.contentType || parsed.contentType,
        rawUrl: String(item.rawUrl || parsed.normalizedUrl).trim(),
        normalizedUrl: parsed.normalizedUrl,
        targetIdentifier: String(item.targetIdentifier || parsed.targetIdentifier).trim().slice(0, 320),
        title: String(item.title || parsed.title).trim().slice(0, 180) || parsed.title,
        notes: String(item.notes || '').trim().slice(0, 500),
        status: 'pending',
        estimatedReward,
        actualReward: null,
        rewardUnit,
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
        summary: `Tautan ${PLATFORMS[task.platformId].name} (${actionType.toUpperCase()}) ditambahkan dengan estimasi ${formatReward(task.estimatedReward, task.rewardUnit)}.`
      });
      added.push(task);
    }
    return { ok: true, added, skipped };
  });
}

/**
 * Mengubah status Pending -> In Progress setelah pengguna mengonfirmasi
 * pembukaan tautan resmi. Konfirmasi harus diberikan secara eksplisit.
 */
export function startTaskWithConfirmation(taskId, confirmation) {
  const confirmed = confirmation === true || confirmation?.confirmedManual === true;
  if (!confirmed) {
    return { ok: false, error: 'Harap centang konfirmasi tindakan manual terlebih dahulu.' };
  }
  const existing = getTaskById(taskId);
  if (!existing) return { ok: false, error: 'Tugas tidak ditemukan.' };
  if (existing.status === 'completed') {
    return { ok: false, error: 'Tugas ini sudah selesai terverifikasi.' };
  }
  if (!['pending', 'in_progress'].includes(existing.status)) {
    return { ok: false, error: 'Status tugas tidak valid untuk dimulai.' };
  }

  return transact(() => {
    const task = getTaskById(taskId);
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
    return { ok: true, task };
  });
}

/**
 * Menyelesaikan tugas hanya melalui alur yang benar:
 * Pending -> konfirmasi buka -> In Progress -> konfirmasi selesai + bukti valid.
 */
export function completeTaskWithProof(taskId, {
  confirmedManual,
  proofType,
  proofReference,
  proofMime = null,
  proofSizeKb = null,
  previewDataUrl = null,
  actualReward
} = {}) {
  const existing = getTaskById(taskId);
  if (!existing) return { ok: false, error: 'Tugas tidak ditemukan.' };
  if (existing.status !== 'in_progress' || !existing.userConfirmedOpen || !existing.startedAt) {
    return {
      ok: false,
      error: 'Tugas harus dimulai melalui konfirmasi pembukaan tautan dan berstatus In Progress sebelum dapat diselesaikan.'
    };
  }
  if (!confirmedManual) {
    return {
      ok: false,
      error: 'Harap centang konfirmasi bahwa Anda telah melakukan tindakan secara manual di aplikasi/situs resmi.'
    };
  }

  const finalReward = parseRewardInput(actualReward);
  if (finalReward === null) return { ok: false, error: 'Nominal reward tidak valid.' };

  const now = new Date().toISOString();
  const proofResult = validateProof({
    id: generateId(),
    type: proofType,
    reference: String(proofReference || '').trim(),
    mime: proofType === 'screenshot' ? proofMime : null,
    sizeKb: proofType === 'screenshot' ? proofSizeKb : null,
    previewDataUrl: proofType === 'screenshot' ? previewDataUrl : null,
    verifiedAt: now
  });
  if (!proofResult.ok) return proofResult;

  return transact(() => {
    const task = getTaskById(taskId);
    const prev = task.status;
    const rewardUnit = REWARD_UNITS.includes(task.rewardUnit)
      ? task.rewardUnit
      : state.settings.rewardUnit;

    task.status = 'completed';
    task.userConfirmedOpen = true;
    task.userConfirmedDone = true;
    task.actualReward = finalReward;
    task.rewardUnit = rewardUnit;
    task.completedAt = now;
    task.updatedAt = now;
    task.proof = proofResult.proof;

    state.rewardEntries = state.rewardEntries.filter((r) => r.taskId !== task.id);
    state.rewardEntries.unshift({
      id: generateId(),
      taskId: task.id,
      platformId: task.platformId,
      actionType: task.actionType,
      amount: finalReward,
      rewardUnit,
      recordedAt: now
    });

    const proofLabel = task.proof.type === 'url'
      ? 'tautan bukti'
      : task.proof.type === 'screenshot'
        ? `screenshot (${task.proof.reference})`
        : 'catatan verifikasi';

    addHistory({
      taskId: task.id,
      taskTitle: task.title,
      platformId: task.platformId,
      eventType: 'completed',
      fromStatus: prev,
      toStatus: 'completed',
      rewardDelta: finalReward,
      rewardUnit,
      summary: `Diselesaikan & diverifikasi manual dengan ${proofLabel}. Reward tercatat: +${formatReward(finalReward, rewardUnit)}.`
    });
    return { ok: true, task };
  });
}

/**
 * Mengembalikan tugas Completed ke In Progress bila pengguna ingin mengoreksi bukti/reward.
 */
export function reopenTask(taskId) {
  const existing = getTaskById(taskId);
  if (!existing) return { ok: false, error: 'Tugas tidak ditemukan.' };
  if (existing.status !== 'completed') {
    return { ok: false, error: 'Hanya tugas Completed yang dapat dibuka ulang.' };
  }

  return transact(() => {
    const task = getTaskById(taskId);
    const prevReward = task.actualReward || 0;
    const rewardUnit = task.rewardUnit || state.settings.rewardUnit;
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
      fromStatus: 'completed',
      toStatus: 'in_progress',
      rewardDelta: prevReward > 0 ? -prevReward : 0,
      rewardUnit,
      summary: `Tugas dibuka kembali untuk verifikasi ulang. Reward ${formatReward(prevReward, rewardUnit)} dikoreksi dari buku besar.`
    });
    return { ok: true, task };
  });
}

/**
 * Mengedit detail tugas. Perubahan tindakan/reward aktual/satuan pada tugas
 * Completed disinkronkan ke catatan reward dalam transaksi yang sama.
 */
export function updateTaskDetails(taskId, patch = {}) {
  const existing = getTaskById(taskId);
  if (!existing) return { ok: false, error: 'Tugas tidak ditemukan.' };
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return { ok: false, error: 'Perubahan tugas tidak valid.' };
  }

  const nextAction = patch.actionType ?? existing.actionType;
  if (!VALID_ACTIONS.includes(nextAction)) {
    return { ok: false, error: 'Jenis tindakan harus Like atau Follow.' };
  }
  if (hasDuplicateTask(existing.normalizedUrl, nextAction, existing.id)) {
    return { ok: false, error: `Tugas dengan tautan ini dan aksi ${nextAction.toUpperCase()} sudah ada.` };
  }

  const title = patch.title === undefined ? existing.title : String(patch.title).trim();
  if (!title || title.length > 180) return { ok: false, error: 'Judul tugas wajib diisi dan maksimal 180 karakter.' };
  const notes = patch.notes === undefined ? existing.notes : String(patch.notes).trim();
  if (notes.length > 500) return { ok: false, error: 'Catatan tugas maksimal 500 karakter.' };

  const estimatedReward = patch.estimatedReward === undefined
    ? existing.estimatedReward
    : parseRewardInput(patch.estimatedReward);
  if (estimatedReward === null) return { ok: false, error: 'Estimasi reward tidak valid.' };

  const rewardUnit = patch.rewardUnit ?? existing.rewardUnit ?? state.settings.rewardUnit;
  if (!REWARD_UNITS.includes(rewardUnit)) return { ok: false, error: 'Satuan reward tidak valid.' };

  let actualReward = existing.actualReward;
  if (patch.actualReward !== undefined) {
    if (existing.status !== 'completed') {
      return { ok: false, error: 'Reward aktual hanya dapat diubah pada tugas Completed.' };
    }
    actualReward = parseRewardInput(patch.actualReward);
    if (actualReward === null) return { ok: false, error: 'Reward aktual tidak valid.' };
  }

  return transact(() => {
    const task = getTaskById(taskId);
    task.title = title;
    task.actionType = nextAction;
    task.estimatedReward = estimatedReward;
    task.notes = notes;
    task.rewardUnit = rewardUnit;
    task.updatedAt = new Date().toISOString();

    if (task.status === 'completed') {
      task.actualReward = actualReward;
      let entry = state.rewardEntries.find((r) => r.taskId === task.id);
      if (!entry) {
        entry = {
          id: generateId(),
          taskId: task.id,
          platformId: task.platformId,
          actionType: task.actionType,
          amount: task.actualReward,
          rewardUnit: task.rewardUnit,
          recordedAt: task.completedAt || task.updatedAt
        };
        state.rewardEntries.unshift(entry);
      } else {
        entry.platformId = task.platformId;
        entry.actionType = task.actionType;
        entry.amount = task.actualReward;
        entry.rewardUnit = task.rewardUnit;
      }
    }

    addHistory({
      taskId: task.id,
      taskTitle: task.title,
      platformId: task.platformId,
      eventType: 'edited',
      summary: `Detail tugas diperbarui (${nextAction.toUpperCase()}, estimasi ${formatReward(task.estimatedReward, task.rewardUnit)}).`
    });
    return { ok: true, task };
  });
}

export function deleteTask(taskId) {
  if (!getTaskById(taskId)) return { ok: false, error: 'Tugas tidak ditemukan.' };
  return transact(() => {
    const idx = state.tasks.findIndex((t) => t.id === taskId);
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
    return { ok: true, removed };
  });
}

export function hasSampleData() {
  return state.tasks.some((t) => t.isSample);
}

export function clearSampleData() {
  return transact(() => {
    const sampleIds = new Set(state.tasks.filter((t) => t.isSample).map((t) => t.id));
    state.tasks = state.tasks.filter((t) => !t.isSample);
    state.rewardEntries = state.rewardEntries.filter((r) => !sampleIds.has(r.taskId));
    state.history = state.history.filter((h) => !sampleIds.has(h.taskId));
    return { ok: true, removedCount: sampleIds.size };
  });
}

export function resetAllData() {
  return transact(() => {
    state = {
      version: APP_VERSION,
      settings: { ...state.settings },
      tasks: [],
      rewardEntries: [],
      history: []
    };
    return { ok: true };
  });
}

export function restoreSampleData() {
  return transact(() => {
    const seedState = validatedSeedState();
    const existingTasks = state.tasks.filter((t) => !t.isSample);
    const existingKeys = new Set(existingTasks.map(
      (t) => `${getCanonicalTaskKey(t.normalizedUrl)}::${t.actionType}`
    ));
    const seedTasks = seedState.tasks.filter(
      (t) => !existingKeys.has(`${getCanonicalTaskKey(t.normalizedUrl)}::${t.actionType}`)
    );
    const seedIds = new Set(seedTasks.map((t) => t.id));
    state.tasks = [...seedTasks, ...existingTasks];
    state.rewardEntries = [
      ...seedState.rewardEntries.filter((r) => seedIds.has(r.taskId)),
      ...state.rewardEntries.filter((r) => !seedIds.has(r.taskId))
    ];
    state.history = [
      ...seedState.history.filter((h) => seedIds.has(h.taskId)),
      ...state.history.filter((h) => !seedIds.has(h.taskId))
    ].slice(0, 500);
    return { ok: true, restoredCount: seedTasks.length };
  });
}

function emptyRewardTotals() {
  return Object.fromEntries(REWARD_UNITS.map((unit) => [unit, 0]));
}

function addRewardTotal(totals, unit, amount) {
  if (REWARD_UNITS.includes(unit)) totals[unit] += Number(amount) || 0;
}

/**
 * Menghitung statistik ringkas. Reward Poin, Rp, dan Coin selalu dipisahkan;
 * field lama earnedReward/potentialReward hanya berisi satuan aktif.
 */
export function computeStats() {
  const currentUnit = state.settings.rewardUnit;
  const total = state.tasks.length;
  const pending = state.tasks.filter((t) => t.status === 'pending').length;
  const inProgress = state.tasks.filter((t) => t.status === 'in_progress').length;
  const completed = state.tasks.filter((t) => t.status === 'completed').length;

  const earnedByUnit = emptyRewardTotals();
  for (const entry of state.rewardEntries) addRewardTotal(earnedByUnit, entry.rewardUnit, entry.amount);

  const potentialByUnit = emptyRewardTotals();
  const totalEstimatedByUnit = emptyRewardTotals();
  for (const task of state.tasks) {
    const unit = REWARD_UNITS.includes(task.rewardUnit) ? task.rewardUnit : currentUnit;
    addRewardTotal(totalEstimatedByUnit, unit, task.estimatedReward);
    if (task.status !== 'completed') addRewardTotal(potentialByUnit, unit, task.estimatedReward);
  }

  const likeCount = state.tasks.filter((t) => t.actionType === 'like').length;
  const followCount = state.tasks.filter((t) => t.actionType === 'follow').length;
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  const byPlatform = Object.keys(PLATFORMS).map((pfId) => {
    const pfTasks = state.tasks.filter((t) => t.platformId === pfId);
    const pfEarnedByUnit = emptyRewardTotals();
    for (const entry of state.rewardEntries.filter((r) => r.platformId === pfId)) {
      addRewardTotal(pfEarnedByUnit, entry.rewardUnit, entry.amount);
    }
    return {
      platformId: pfId,
      name: PLATFORMS[pfId].name,
      color: PLATFORMS[pfId].color,
      iconClass: PLATFORMS[pfId].iconClass,
      total: pfTasks.length,
      pending: pfTasks.filter((t) => t.status === 'pending').length,
      inProgress: pfTasks.filter((t) => t.status === 'in_progress').length,
      completed: pfTasks.filter((t) => t.status === 'completed').length,
      earnedReward: pfEarnedByUnit[currentUnit],
      earnedByUnit: pfEarnedByUnit
    };
  });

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
    const rewardByUnit = emptyRewardTotals();
    for (const entry of dayRewards) addRewardTotal(rewardByUnit, entry.rewardUnit, entry.amount);
    last7Days.push({
      label: new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(dayStart).replace('.', ''),
      dateLabel: new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short' }).format(dayStart),
      completedCount: dayRewards.length,
      rewardSum: rewardByUnit[currentUnit],
      rewardByUnit
    });
  }

  return {
    total,
    pending,
    inProgress,
    completed,
    earnedReward: earnedByUnit[currentUnit],
    earnedByUnit,
    potentialReward: potentialByUnit[currentUnit],
    potentialByUnit,
    totalEstimated: totalEstimatedByUnit[currentUnit],
    totalEstimatedByUnit,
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
    data: cloneState(state)
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Impor backup JSON dengan validasi ketat dan transaksi. Bila file tidak
 * valid atau penyimpanan gagal, state lama tetap dipertahankan.
 */
export function importBackupJson(jsonText) {
  if (typeof jsonText !== 'string' || jsonText.length > MAX_BACKUP_TEXT_LENGTH) {
    return { ok: false, error: 'File backup terlalu besar atau tidak dapat dibaca.' };
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'File JSON rusak atau tidak dapat dibaca.' };
  }

  const validated = validateBackupPayload(parsed);
  if (!validated.ok) return validated;

  return transact(() => {
    state = validated.state;
    addHistory({
      taskId: null,
      taskTitle: 'Backup JSON Dipulihkan',
      platformId: 'youtube',
      eventType: 'backup_imported',
      summary: `Memulihkan ${state.tasks.length} tugas dan ${state.rewardEntries.length} catatan reward dari file backup.`
    });
    return { ok: true, count: state.tasks.length };
  });
}

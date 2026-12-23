/**
 * Validasi ketat untuk data lokal dan backup JSON VBOOST AI ASSISTANT.
 *
 * Modul ini tidak mempercayai isi file impor. Setiap objek diperiksa
 * field-per-field, nilai enum dibatasi, relasi reward/history diverifikasi,
 * dan preview screenshot hanya diterima sebagai data URL gambar yang valid.
 */

import {
  APP_VERSION,
  PLATFORMS,
  REWARD_UNITS,
  VALID_ACTIONS,
  VALID_CONTENT_TYPES,
  VALID_HISTORY_EVENTS,
  VALID_PROOF_TYPES,
  VALID_STATUSES,
  isSafeHttpUrl,
  isSafeImageDataUrl
} from './config.js';
import { getCanonicalTaskKey, parseTaskUrl } from './linkParser.js';

export const DEFAULT_SETTINGS = {
  rewardUnit: 'Poin',
  defaultLikeReward: 100,
  defaultFollowReward: 250,
  requireProof: true
};

const MAX_TASKS = 10000;
const MAX_REWARD_ENTRIES = 10000;
const MAX_HISTORY = 10000;
const MAX_ID_LENGTH = 160;
const MAX_TITLE_LENGTH = 200;
const MAX_NOTES_LENGTH = 1000;
const MAX_URL_LENGTH = 4096;
const MAX_PROOF_REFERENCE_LENGTH = 4096;
const MAX_SUMMARY_LENGTH = 2000;

const SETTINGS_FIELDS = new Set(['rewardUnit', 'defaultLikeReward', 'defaultFollowReward', 'requireProof']);
const TASK_FIELDS = new Set([
  'id', 'platformId', 'actionType', 'contentType', 'rawUrl', 'normalizedUrl',
  'targetIdentifier', 'title', 'notes', 'status', 'estimatedReward',
  'actualReward', 'rewardUnit', 'userConfirmedOpen', 'userConfirmedDone',
  'proof', 'isSample', 'startedAt', 'completedAt', 'createdAt', 'updatedAt'
]);
const PROOF_FIELDS = new Set(['id', 'type', 'reference', 'mime', 'sizeKb', 'previewDataUrl', 'verifiedAt']);
const REWARD_FIELDS = new Set(['id', 'taskId', 'platformId', 'actionType', 'amount', 'rewardUnit', 'recordedAt']);
const HISTORY_FIELDS = new Set([
  'id', 'taskId', 'taskTitle', 'platformId', 'eventType', 'fromStatus',
  'toStatus', 'rewardDelta', 'rewardUnit', 'summary', 'occurredAt'
]);
const STATE_FIELDS = new Set(['version', 'settings', 'tasks', 'rewardEntries', 'history']);
const BACKUP_FIELDS = new Set(['app', 'schemaVersion', 'exportedAt', 'data']);

function fail(error) {
  return { ok: false, error };
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyFields(value, allowed, label) {
  const unknown = Object.keys(value).filter((key) => !allowed.has(key));
  return unknown.length === 0
    ? null
    : `${label} memiliki field tidak dikenal: ${unknown.join(', ')}.`;
}

function isValidId(value) {
  return typeof value === 'string'
    && value.trim().length > 0
    && value.length <= MAX_ID_LENGTH
    && !/[\u0000-\u001f\u007f]/.test(value);
}

function isBoundedString(value, maxLength, { allowEmpty = false } = {}) {
  return typeof value === 'string'
    && value.length <= maxLength
    && (allowEmpty || value.trim().length > 0)
    && !value.includes('\u0000');
}

function isFiniteNonNegative(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isValidDate(value) {
  return typeof value === 'string'
    && value.length <= 64
    && !Number.isNaN(Date.parse(value));
}

function isValidNullableDate(value) {
  return value === null || value === undefined || isValidDate(value);
}

function dateValue(value) {
  return value ? Date.parse(value) : null;
}

export function validateSettings(input = {}) {
  if (!isPlainObject(input)) return fail('Pengaturan backup harus berupa objek.');
  const unknownError = hasOnlyFields(input, SETTINGS_FIELDS, 'Pengaturan');
  if (unknownError) return fail(unknownError);

  const settings = { ...DEFAULT_SETTINGS };
  if ('rewardUnit' in input) {
    if (!REWARD_UNITS.includes(input.rewardUnit)) {
      return fail('Satuan reward harus Poin, Rp, atau Coin.');
    }
    settings.rewardUnit = input.rewardUnit;
  }
  for (const field of ['defaultLikeReward', 'defaultFollowReward']) {
    if (field in input) {
      if (!isFiniteNonNegative(input[field])) {
        return fail(`${field} harus berupa angka finite yang tidak negatif.`);
      }
      settings[field] = input[field];
    }
  }
  if ('requireProof' in input && typeof input.requireProof !== 'boolean') {
    return fail('requireProof harus berupa boolean.');
  }
  // Bukti selalu wajib demi integritas penyelesaian tugas.
  settings.requireProof = true;
  return { ok: true, settings };
}

export function validateProof(proof, label = 'Bukti') {
  if (!isPlainObject(proof)) return fail(`${label} harus berupa objek.`);
  const unknownError = hasOnlyFields(proof, PROOF_FIELDS, label);
  if (unknownError) return fail(unknownError);
  if (!isValidId(proof.id)) return fail(`${label} memiliki ID tidak valid.`);
  if (!VALID_PROOF_TYPES.includes(proof.type)) return fail(`${label} memiliki jenis tidak valid.`);
  if (!isBoundedString(proof.reference, MAX_PROOF_REFERENCE_LENGTH)) {
    return fail(`${label} memiliki referensi tidak valid.`);
  }
  if (!isValidDate(proof.verifiedAt)) return fail(`${label} memiliki waktu verifikasi tidak valid.`);

  const reference = proof.reference.trim();
  const clean = {
    id: proof.id,
    type: proof.type,
    reference,
    mime: null,
    sizeKb: null,
    previewDataUrl: null,
    verifiedAt: proof.verifiedAt
  };

  if (proof.type === 'note') {
    if (reference.length < 5 || reference.length > 2000) {
      return fail('Catatan bukti harus berisi 5 sampai 2.000 karakter.');
    }
    if (proof.mime != null || proof.sizeKb != null || proof.previewDataUrl != null) {
      return fail('Bukti catatan tidak boleh membawa metadata screenshot.');
    }
    return { ok: true, proof: clean };
  }

  if (proof.type === 'url') {
    if (!isSafeHttpUrl(reference)) return fail('Tautan bukti harus berupa URL http/https yang valid.');
    if (proof.mime != null || proof.sizeKb != null || proof.previewDataUrl != null) {
      return fail('Bukti tautan tidak boleh membawa metadata screenshot.');
    }
    return { ok: true, proof: clean };
  }

  // Screenshot harus benar-benar membawa gambar yang dapat diverifikasi,
  // bukan hanya nama file.
  if (/[\\/]/.test(reference) || reference.length > 255) {
    return fail('Nama file screenshot tidak valid.');
  }
  if (!/^image\/(jpeg|png|webp|gif)$/.test(String(proof.mime || ''))) {
    return fail('Screenshot harus memiliki tipe MIME gambar yang valid.');
  }
  if (!isFiniteNonNegative(proof.sizeKb) || proof.sizeKb === 0 || proof.sizeKb > 20480) {
    return fail('Ukuran screenshot harus lebih dari 0 dan maksimal 20.480 KB.');
  }
  if (!isSafeImageDataUrl(proof.previewDataUrl)) {
    return fail('Preview screenshot harus berupa data URL JPEG, PNG, atau WebP yang valid.');
  }
  clean.mime = proof.mime;
  clean.sizeKb = proof.sizeKb;
  clean.previewDataUrl = proof.previewDataUrl;
  return { ok: true, proof: clean };
}

function validateTask(task, index, settings) {
  const label = `Tugas ke-${index + 1}`;
  if (!isPlainObject(task)) return fail(`${label} harus berupa objek.`);
  const unknownError = hasOnlyFields(task, TASK_FIELDS, label);
  if (unknownError) return fail(unknownError);

  if (!isValidId(task.id)) return fail(`${label} memiliki ID tidak valid.`);
  if (!PLATFORMS[task.platformId]) return fail(`${label} memiliki platform tidak valid.`);
  if (!VALID_ACTIONS.includes(task.actionType)) return fail(`${label} memiliki actionType tidak valid.`);
  if (!VALID_CONTENT_TYPES.includes(task.contentType)) return fail(`${label} memiliki contentType tidak valid.`);
  if (!VALID_STATUSES.includes(task.status)) return fail(`${label} memiliki status tidak valid.`);
  if (!isBoundedString(task.rawUrl, MAX_URL_LENGTH) || !isSafeHttpUrl(task.rawUrl)) {
    return fail(`${label} memiliki rawUrl tidak valid.`);
  }
  if (!isBoundedString(task.normalizedUrl, MAX_URL_LENGTH) || !isSafeHttpUrl(task.normalizedUrl)) {
    return fail(`${label} memiliki normalizedUrl tidak valid.`);
  }
  if (!isBoundedString(task.targetIdentifier, 320)) {
    return fail(`${label} memiliki targetIdentifier tidak valid.`);
  }
  if (!isBoundedString(task.title, MAX_TITLE_LENGTH)) return fail(`${label} memiliki judul tidak valid.`);
  if (!isBoundedString(task.notes ?? '', MAX_NOTES_LENGTH, { allowEmpty: true })) {
    return fail(`${label} memiliki catatan tidak valid.`);
  }
  if (!isFiniteNonNegative(task.estimatedReward)) {
    return fail(`${label} memiliki estimatedReward tidak valid.`);
  }
  if (!(task.actualReward === null || task.actualReward === undefined || isFiniteNonNegative(task.actualReward))) {
    return fail(`${label} memiliki actualReward tidak valid.`);
  }
  if (task.rewardUnit !== undefined && !REWARD_UNITS.includes(task.rewardUnit)) {
    return fail(`${label} memiliki rewardUnit tidak valid.`);
  }
  for (const field of ['userConfirmedOpen', 'userConfirmedDone', 'isSample']) {
    if (typeof task[field] !== 'boolean') return fail(`${label} memiliki ${field} yang harus boolean.`);
  }
  for (const field of ['startedAt', 'completedAt', 'createdAt', 'updatedAt']) {
    if (!isValidNullableDate(task[field])) return fail(`${label} memiliki ${field} tidak valid.`);
  }
  if (!isValidDate(task.createdAt) || !isValidDate(task.updatedAt)) {
    return fail(`${label} wajib memiliki createdAt dan updatedAt yang valid.`);
  }
  if (dateValue(task.updatedAt) < dateValue(task.createdAt)) {
    return fail(`${label} memiliki updatedAt sebelum createdAt.`);
  }
  if (task.startedAt && dateValue(task.startedAt) < dateValue(task.createdAt)) {
    return fail(`${label} memiliki startedAt sebelum createdAt.`);
  }
  if (task.completedAt && dateValue(task.completedAt) < dateValue(task.createdAt)) {
    return fail(`${label} memiliki completedAt sebelum createdAt.`);
  }

  const rawParsed = parseTaskUrl(task.rawUrl);
  const normalizedParsed = parseTaskUrl(task.normalizedUrl);
  if (!rawParsed.valid || rawParsed.platformId !== task.platformId) {
    return fail(`${label} memiliki rawUrl yang tidak sesuai platform.`);
  }
  if (!normalizedParsed.valid || normalizedParsed.platformId !== task.platformId) {
    return fail(`${label} memiliki normalizedUrl yang tidak sesuai platform.`);
  }
  if (rawParsed.canonicalKey !== normalizedParsed.canonicalKey) {
    return fail(`${label} memiliki rawUrl dan normalizedUrl yang tidak ekuivalen.`);
  }
  if (normalizedParsed.contentType !== task.contentType) {
    return fail(`${label} memiliki contentType yang tidak sesuai URL.`);
  }

  let proof = null;
  if (task.proof !== null && task.proof !== undefined) {
    const proofResult = validateProof(task.proof, `${label} bukti`);
    if (!proofResult.ok) return proofResult;
    proof = proofResult.proof;
  }

  if (task.status === 'pending') {
    if (task.userConfirmedOpen || task.userConfirmedDone || proof || task.actualReward != null || task.completedAt) {
      return fail(`${label} berstatus Pending tetapi membawa data penyelesaian.`);
    }
  }
  if (task.status === 'in_progress') {
    if (!task.userConfirmedOpen || task.userConfirmedDone || proof || task.actualReward != null || task.completedAt || !task.startedAt) {
      return fail(`${label} berstatus In Progress tetapi alur konfirmasinya tidak konsisten.`);
    }
  }
  if (task.status === 'completed') {
    if (!task.userConfirmedOpen || !task.userConfirmedDone || !proof || !isFiniteNonNegative(task.actualReward) || !task.startedAt || !task.completedAt) {
      return fail(`${label} berstatus Completed tetapi konfirmasi, bukti, reward, atau waktunya tidak lengkap.`);
    }
  }

  return {
    ok: true,
    task: {
      id: task.id,
      platformId: task.platformId,
      actionType: task.actionType,
      contentType: task.contentType,
      rawUrl: task.rawUrl.trim(),
      normalizedUrl: normalizedParsed.normalizedUrl,
      targetIdentifier: task.targetIdentifier.trim(),
      title: task.title.trim(),
      notes: String(task.notes ?? '').trim(),
      status: task.status,
      estimatedReward: task.estimatedReward,
      actualReward: task.actualReward ?? null,
      rewardUnit: task.rewardUnit || settings.rewardUnit,
      userConfirmedOpen: task.userConfirmedOpen,
      userConfirmedDone: task.userConfirmedDone,
      proof,
      isSample: task.isSample,
      startedAt: task.startedAt ?? null,
      completedAt: task.completedAt ?? null,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt
    },
    canonicalKey: normalizedParsed.canonicalKey
  };
}

function validateRewardEntry(entry, index, tasksById) {
  const label = `Catatan reward ke-${index + 1}`;
  if (!isPlainObject(entry)) return fail(`${label} harus berupa objek.`);
  const unknownError = hasOnlyFields(entry, REWARD_FIELDS, label);
  if (unknownError) return fail(unknownError);
  if (!isValidId(entry.id) || !isValidId(entry.taskId)) return fail(`${label} memiliki ID tidak valid.`);
  const task = tasksById.get(entry.taskId);
  if (!task) return fail(`${label} merujuk tugas yang tidak ada.`);
  if (task.status !== 'completed') return fail(`${label} merujuk tugas yang belum Completed.`);
  if (!PLATFORMS[entry.platformId] || entry.platformId !== task.platformId) {
    return fail(`${label} memiliki platform yang tidak konsisten.`);
  }
  if (!VALID_ACTIONS.includes(entry.actionType) || entry.actionType !== task.actionType) {
    return fail(`${label} memiliki actionType yang tidak konsisten.`);
  }
  if (!REWARD_UNITS.includes(entry.rewardUnit) || entry.rewardUnit !== task.rewardUnit) {
    return fail(`${label} memiliki rewardUnit yang tidak konsisten.`);
  }
  if (!isFiniteNonNegative(entry.amount) || entry.amount !== task.actualReward) {
    return fail(`${label} memiliki nominal yang tidak sama dengan actualReward tugas.`);
  }
  if (!isValidDate(entry.recordedAt)) return fail(`${label} memiliki recordedAt tidak valid.`);
  return {
    ok: true,
    entry: {
      id: entry.id,
      taskId: entry.taskId,
      platformId: entry.platformId,
      actionType: entry.actionType,
      amount: entry.amount,
      rewardUnit: entry.rewardUnit,
      recordedAt: entry.recordedAt
    }
  };
}

function validateHistoryItem(item, index, tasksById) {
  const label = `Riwayat ke-${index + 1}`;
  if (!isPlainObject(item)) return fail(`${label} harus berupa objek.`);
  const unknownError = hasOnlyFields(item, HISTORY_FIELDS, label);
  if (unknownError) return fail(unknownError);
  if (!isValidId(item.id)) return fail(`${label} memiliki ID tidak valid.`);
  if (!(item.taskId === null || item.taskId === undefined || isValidId(item.taskId))) {
    return fail(`${label} memiliki taskId tidak valid.`);
  }
  if (item.taskId && !tasksById.has(item.taskId)) {
    return fail(`${label} merujuk tugas yang tidak ada.`);
  }
  if (!isBoundedString(item.taskTitle, MAX_TITLE_LENGTH)) return fail(`${label} memiliki judul tidak valid.`);
  if (!PLATFORMS[item.platformId]) return fail(`${label} memiliki platform tidak valid.`);
  if (item.taskId && tasksById.get(item.taskId).platformId !== item.platformId) {
    return fail(`${label} memiliki platform yang tidak konsisten.`);
  }
  if (!VALID_HISTORY_EVENTS.includes(item.eventType)) return fail(`${label} memiliki eventType tidak valid.`);
  for (const field of ['fromStatus', 'toStatus']) {
    if (!(item[field] === null || item[field] === undefined || VALID_STATUSES.includes(item[field]))) {
      return fail(`${label} memiliki ${field} tidak valid.`);
    }
  }
  if (!(item.rewardDelta === null || item.rewardDelta === undefined
    || (typeof item.rewardDelta === 'number' && Number.isFinite(item.rewardDelta)))) {
    return fail(`${label} memiliki rewardDelta tidak valid.`);
  }
  if (item.rewardUnit !== undefined && item.rewardUnit !== null && !REWARD_UNITS.includes(item.rewardUnit)) {
    return fail(`${label} memiliki rewardUnit tidak valid.`);
  }
  if (!isBoundedString(item.summary, MAX_SUMMARY_LENGTH)) return fail(`${label} memiliki ringkasan tidak valid.`);
  if (!isValidDate(item.occurredAt)) return fail(`${label} memiliki occurredAt tidak valid.`);
  return {
    ok: true,
    item: {
      id: item.id,
      taskId: item.taskId ?? null,
      taskTitle: item.taskTitle.trim(),
      platformId: item.platformId,
      eventType: item.eventType,
      fromStatus: item.fromStatus ?? null,
      toStatus: item.toStatus ?? null,
      rewardDelta: item.rewardDelta ?? null,
      rewardUnit: item.rewardUnit ?? null,
      summary: item.summary.trim(),
      occurredAt: item.occurredAt
    }
  };
}

/**
 * Memvalidasi state mentah dari localStorage atau bagian `data` backup.
 * Fungsi ini tidak mengubah input; hasil sukses adalah salinan bersih.
 */
export function validateState(input) {
  if (!isPlainObject(input)) return fail('Data harus berupa objek.');
  const unknownError = hasOnlyFields(input, STATE_FIELDS, 'Data');
  if (unknownError) return fail(unknownError);
  if (input.version !== undefined && typeof input.version !== 'string') {
    return fail('Versi data tidak valid.');
  }
  if (!Array.isArray(input.tasks)) return fail('Data wajib memiliki daftar tasks.');
  if (input.tasks.length > MAX_TASKS) return fail(`Jumlah tugas melebihi batas ${MAX_TASKS}.`);
  if (input.rewardEntries !== undefined && !Array.isArray(input.rewardEntries)) {
    return fail('rewardEntries harus berupa daftar.');
  }
  if (input.history !== undefined && !Array.isArray(input.history)) {
    return fail('history harus berupa daftar.');
  }
  const rewardInput = input.rewardEntries ?? [];
  const historyInput = input.history ?? [];
  if (rewardInput.length > MAX_REWARD_ENTRIES) return fail(`Jumlah catatan reward melebihi batas ${MAX_REWARD_ENTRIES}.`);
  if (historyInput.length > MAX_HISTORY) return fail(`Jumlah riwayat melebihi batas ${MAX_HISTORY}.`);

  const settingsResult = validateSettings(input.settings ?? {});
  if (!settingsResult.ok) return settingsResult;
  const settings = settingsResult.settings;

  const tasks = [];
  const tasksById = new Map();
  const canonicalActions = new Set();
  for (let i = 0; i < input.tasks.length; i++) {
    const result = validateTask(input.tasks[i], i, settings);
    if (!result.ok) return result;
    if (tasksById.has(result.task.id)) return fail(`ID tugas duplikat: ${result.task.id}.`);
    const duplicateKey = `${result.canonicalKey}::${result.task.actionType}`;
    if (canonicalActions.has(duplicateKey)) {
      return fail(`Tugas duplikat ekuivalen ditemukan pada tugas ke-${i + 1}.`);
    }
    canonicalActions.add(duplicateKey);
    tasks.push(result.task);
    tasksById.set(result.task.id, result.task);
  }

  // Tugas lama yang belum memiliki rewardUnit pada tugas selesai harus
  // mengikuti satuan catatan reward-nya, bukan satuan pengaturan saat ini.
  // Karena validateTask memakai settings sebagai fallback, sesuaikan di sini
  // sebelum relasi reward diperiksa secara ketat.
  for (const entry of rewardInput) {
    if (isPlainObject(entry) && tasksById.has(entry.taskId) && REWARD_UNITS.includes(entry.rewardUnit)) {
      const originalTask = input.tasks.find((task) => task?.id === entry.taskId);
      if (originalTask && originalTask.rewardUnit === undefined) {
        tasksById.get(entry.taskId).rewardUnit = entry.rewardUnit;
      }
    }
  }

  const rewardEntries = [];
  const rewardIds = new Set();
  const rewardTaskIds = new Set();
  for (let i = 0; i < rewardInput.length; i++) {
    const result = validateRewardEntry(rewardInput[i], i, tasksById);
    if (!result.ok) return result;
    if (rewardIds.has(result.entry.id)) return fail(`ID catatan reward duplikat: ${result.entry.id}.`);
    if (rewardTaskIds.has(result.entry.taskId)) {
      return fail('Satu tugas tidak boleh memiliki lebih dari satu catatan reward.');
    }
    rewardIds.add(result.entry.id);
    rewardTaskIds.add(result.entry.taskId);
    rewardEntries.push(result.entry);
  }
  for (const task of tasks) {
    if (task.status === 'completed' && !rewardTaskIds.has(task.id)) {
      return fail(`Tugas Completed "${task.title}" tidak memiliki catatan reward.`);
    }
  }

  const history = [];
  const historyIds = new Set();
  for (let i = 0; i < historyInput.length; i++) {
    const result = validateHistoryItem(historyInput[i], i, tasksById);
    if (!result.ok) return result;
    if (historyIds.has(result.item.id)) return fail(`ID riwayat duplikat: ${result.item.id}.`);
    historyIds.add(result.item.id);
    history.push(result.item);
  }

  return {
    ok: true,
    state: {
      version: APP_VERSION,
      settings,
      tasks,
      rewardEntries,
      history
    }
  };
}

/**
 * Memvalidasi payload file backup, termasuk format lama berupa state mentah.
 */
export function validateBackupPayload(payload) {
  if (!isPlainObject(payload)) return fail('Format file backup tidak sesuai dengan VBOOST AI ASSISTANT.');

  if ('data' in payload) {
    const unknownError = hasOnlyFields(payload, BACKUP_FIELDS, 'File backup');
    if (unknownError) return fail(unknownError);
    if (payload.app !== undefined && payload.app !== 'VBOOST AI ASSISTANT') {
      return fail('File backup bukan milik VBOOST AI ASSISTANT.');
    }
    if (payload.schemaVersion !== undefined
      && !(typeof payload.schemaVersion === 'string' && /^1\.\d+\.\d+$/.test(payload.schemaVersion))) {
      return fail('Versi skema backup tidak didukung.');
    }
    if (payload.exportedAt !== undefined && !isValidDate(payload.exportedAt)) {
      return fail('Waktu ekspor backup tidak valid.');
    }
    return validateState(payload.data);
  }

  return validateState(payload);
}

export function canonicalKeyForTask(task) {
  return task ? getCanonicalTaskKey(task.normalizedUrl) : null;
}

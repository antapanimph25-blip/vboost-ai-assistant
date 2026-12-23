/**
 * VBOOST AI ASSISTANT — Mode Kerja VBoost (Tahap 2C)
 *
 * Pendamping manual untuk cabinet VBoost. Modul ini TIDAK terhubung ke
 * akun VBoost: tidak mengambil tugas, tidak menekan Start/Visit, tidak
 * melakukan aksi sosial, tidak menyelesaikan captcha, dan tidak mengirim
 * bukti. Pengguna menyalin/menulis detail tugas, mengerjakan sendiri di
 * cabinet/aplikasi resmi, lalu memakai modul ini untuk antrean, checklist,
 * bukti lokal, dan pemantauan status.
 *
 * Data disimpan terpisah dari data Tahap 1/2A/2B agar backup lama dan
 * sistem localStorage lama tidak berubah.
 */

import {
  generateId,
  isSafeHttpUrl,
  isSafeImageDataUrl
} from './config.js';

export const VBOOST_WORK_STORAGE_KEY = 'vboost_work_v1';
export const VBOOST_WORK_CORRUPT_BACKUP_KEY = `${VBOOST_WORK_STORAGE_KEY}_corrupt_backup`;
export const VBOOST_WORK_VERSION = 1;

const MAX_IMPORT_TEXT_LENGTH = 12_000_000;
const MAX_SESSIONS = 2000;

export const VBOOST_PLATFORMS = {
  instagram: {
    id: 'instagram',
    label: 'Instagram',
    cabinetUrl: 'https://vboost.io/cabinet/social/ig',
    warning: 'Untuk Instagram, siapkan screenshot bukti. Cabinet menyatakan bukti diperiksa AI sekitar 1 menit.'
  },
  tiktok: {
    id: 'tiktok',
    label: 'TikTok',
    cabinetUrl: 'https://vboost.io/cabinet/social/tt',
    warning: 'Pastikan akun TikTok tertaut yang aktif di cabinet sama dengan akun yang Anda pakai mengerjakan tugas.'
  },
  telegram: {
    id: 'telegram',
    label: 'Telegram',
    cabinetUrl: 'https://vboost.io/cabinet/social/tg',
    warning: 'Jangan keluar dari channel/grup terlalu cepat; cabinet memperingatkan reward dapat dibatalkan.'
  },
  youtube: {
    id: 'youtube',
    label: 'YouTube',
    cabinetUrl: 'https://vboost.io/cabinet/social/yt',
    warning: 'Pastikan akun YouTube tertaut yang aktif di cabinet sama dengan akun yang Anda pakai mengerjakan tugas.'
  },
  surfing: {
    id: 'surfing',
    label: 'Surfing',
    cabinetUrl: 'https://vboost.io/cabinet/surf',
    warning: 'Hanya satu kunjungan surfing aktif pada satu waktu. Selesaikan captcha keluar sendiri; timer aplikasi ini tidak membuka situs atau mengklik apa pun.'
  },
  other: {
    id: 'other',
    label: 'Other tasks',
    cabinetUrl: 'https://vboost.io/cabinet/tasks/other',
    warning: 'Baca deskripsi bebas tugas dengan teliti dan periksa apakah screenshot bukti diminta sebelum menekan Start.'
  }
};

export const VBOOST_PLATFORM_LIST = Object.values(VBOOST_PLATFORMS);

export const VBOOST_ACTIONS = {
  like: 'Like',
  follow: 'Follow',
  comment: 'Comment',
  join: 'Join',
  reaction: 'Reaction',
  view: 'View',
  subscribe: 'Subscribe',
  visit: 'Visit',
  register: 'Register',
  review: 'Review',
  install: 'Install',
  manual: 'Manual'
};

export const VBOOST_STATUSES = {
  queued: 'Antre',
  in_progress: 'In progress',
  proof_ready: 'Bukti siap',
  submitted: 'Bukti terkirim',
  in_review: 'In review',
  paid: 'Paid',
  rejected: 'Rejected',
  appeal: 'Appeal'
};

export const VBOOST_PROOF_TYPES = {
  none: 'Tidak wajib',
  note: 'Catatan bukti',
  screenshot: 'Screenshot',
  note_or_screenshot: 'Catatan atau screenshot'
};

export const VBOOST_HISTORY_URL = 'https://vboost.io/cabinet/completions';

const PLATFORM_IDS = Object.keys(VBOOST_PLATFORMS);
const ACTION_IDS = Object.keys(VBOOST_ACTIONS);
const STATUS_IDS = Object.keys(VBOOST_STATUSES);
const PROOF_TYPE_IDS = Object.keys(VBOOST_PROOF_TYPES);

const STATE_FIELDS = ['version', 'payoutTargetUsd', 'sessions'];
const SESSION_FIELDS = [
  'id', 'platform', 'action', 'title', 'targetUrl', 'sourceUrl',
  'linkedAccount', 'instruction', 'rewardUsd', 'slotsRemaining',
  'slotsTotal', 'durationSeconds', 'proofRequired', 'proofType', 'status',
  'proofNote', 'proofScreenshot', 'rejectionReason', 'notes',
  'startedAt', 'proofReadyAt', 'submittedAt', 'reviewAt', 'paidAt',
  'rejectedAt', 'appealAt', 'createdAt', 'updatedAt'
];
const SCREENSHOT_FIELDS = ['fileName', 'mime', 'sizeKb', 'dataUrl', 'addedAt'];
const EDITABLE_FIELDS = [
  'platform', 'action', 'title', 'targetUrl', 'linkedAccount', 'instruction',
  'rewardUsd', 'slotsRemaining', 'slotsTotal', 'durationSeconds',
  'proofRequired', 'proofType', 'proofNote', 'proofScreenshot', 'notes'
];

const ALLOWED_TRANSITIONS = {
  queued: ['in_progress'],
  in_progress: ['proof_ready'],
  proof_ready: ['submitted'],
  submitted: ['in_review', 'paid', 'rejected'],
  in_review: ['paid', 'rejected'],
  paid: [],
  rejected: ['appeal', 'queued'],
  appeal: ['in_review', 'paid', 'rejected']
};

function createEmptyState() {
  return {
    version: VBOOST_WORK_VERSION,
    // Target pribadi yang dapat diubah pengguna. Nilai awal ini bukan
    // klaim minimum payout resmi dan bukan saldo VBoost yang terhubung.
    payoutTargetUsd: 0.25,
    sessions: []
  };
}

let state = createEmptyState();
let storageWarning = null;
let corruptRawPending = null;
let corruptBackupSaved = false;

function clone(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasOnlyFields(value, fields) {
  return Object.keys(value).every((field) => fields.includes(field));
}

function cleanText(value, maxLength) {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'string') return null;
  const cleaned = value.trim();
  return cleaned.length <= maxLength ? cleaned : null;
}

function parseUsd(value) {
  let parsed;
  if (typeof value === 'number') {
    parsed = value;
  } else if (typeof value === 'string' && value.trim() !== '') {
    const normalized = value.trim().replace(/^\$/, '').replace(/\s*USD$/i, '').trim();
    // Terima desimal koma ala Indonesia bila tidak ada titik desimal.
    const decimalNormalized = normalized.includes('.')
      ? normalized.replace(/,/g, '')
      : normalized.replace(',', '.');
    parsed = Number(decimalNormalized);
  } else {
    return null;
  }
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100000) return null;
  return Math.round(parsed * 1_000_000) / 1_000_000;
}

function parseOptionalInteger(value, { min = 0, max = 1_000_000_000 } = {}) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return undefined;
  return parsed;
}

function validIsoOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

export function formatUsd(value) {
  const amount = parseUsd(value) ?? 0;
  return `$${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 4,
    maximumFractionDigits: 6
  }).format(amount)}`;
}

function validateScreenshot(value) {
  if (value === null || value === undefined) return { ok: true, screenshot: null };
  if (!isPlainObject(value) || !hasOnlyFields(value, SCREENSHOT_FIELDS)) {
    return { ok: false, error: 'Data screenshot bukti tidak valid.' };
  }
  const fileName = cleanText(value.fileName, 180);
  const mime = cleanText(value.mime, 40);
  const addedAt = validIsoOrNull(value.addedAt);
  const sizeKb = typeof value.sizeKb === 'number' ? value.sizeKb : Number(value.sizeKb);
  if (!fileName || fileName.includes('/') || fileName.includes('\\')) {
    return { ok: false, error: 'Nama file screenshot bukti tidak valid.' };
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
    return { ok: false, error: 'Format screenshot bukti harus JPEG, PNG, atau WebP.' };
  }
  if (!Number.isFinite(sizeKb) || sizeKb <= 0 || sizeKb > 15 * 1024) {
    return { ok: false, error: 'Ukuran screenshot bukti tidak valid.' };
  }
  if (!isSafeImageDataUrl(value.dataUrl)) {
    return { ok: false, error: 'Isi screenshot bukti bukan gambar valid.' };
  }
  const dataMime = /^data:image\/(jpeg|png|webp);base64,/.exec(value.dataUrl)?.[1];
  if (`image/${dataMime}` !== mime) {
    return { ok: false, error: 'Format screenshot bukti tidak cocok dengan isi gambar.' };
  }
  if (addedAt === undefined) {
    return { ok: false, error: 'Waktu screenshot bukti tidak valid.' };
  }
  return {
    ok: true,
    screenshot: {
      fileName,
      mime,
      sizeKb: Math.round(sizeKb * 10) / 10,
      dataUrl: value.dataUrl,
      addedAt
    }
  };
}

export function hasRequiredProof(session) {
  if (!session?.proofRequired) return true;
  const hasNote = typeof session.proofNote === 'string' && session.proofNote.trim().length >= 5;
  const hasScreenshot = Boolean(session.proofScreenshot?.dataUrl)
    && isSafeImageDataUrl(session.proofScreenshot.dataUrl);
  if (session.proofType === 'screenshot') return hasScreenshot;
  if (session.proofType === 'note') return hasNote;
  if (session.proofType === 'note_or_screenshot') return hasNote || hasScreenshot;
  return false;
}

function validateSession(input, { requireId = true } = {}) {
  if (!isPlainObject(input) || !hasOnlyFields(input, SESSION_FIELDS)) {
    return { ok: false, error: 'Format sesi Mode Kerja VBoost tidak valid.' };
  }

  const now = new Date().toISOString();
  const id = cleanText(input.id || (requireId ? '' : generateId()), 100);
  const platform = cleanText(input.platform, 30);
  const action = cleanText(input.action, 30);
  const title = cleanText(input.title, 240);
  const targetUrl = cleanText(input.targetUrl, 2000);
  const linkedAccount = cleanText(input.linkedAccount, 80);
  const instruction = cleanText(input.instruction, 2000);
  const proofNote = cleanText(input.proofNote, 2000);
  const rejectionReason = cleanText(input.rejectionReason, 1000);
  const notes = cleanText(input.notes, 2000);
  const status = cleanText(input.status || 'queued', 30);
  const proofType = cleanText(input.proofType || 'note_or_screenshot', 40);
  const proofRequired = input.proofRequired === undefined
    ? proofType !== 'none'
    : input.proofRequired;
  const rewardUsd = parseUsd(input.rewardUsd ?? 0);
  const slotsRemaining = parseOptionalInteger(input.slotsRemaining);
  const slotsTotal = parseOptionalInteger(input.slotsTotal);
  const durationSeconds = parseOptionalInteger(input.durationSeconds, { min: 1, max: 86400 });
  const screenshotResult = validateScreenshot(input.proofScreenshot);

  const timestamps = {};
  for (const field of [
    'startedAt', 'proofReadyAt', 'submittedAt', 'reviewAt', 'paidAt',
    'rejectedAt', 'appealAt', 'createdAt', 'updatedAt'
  ]) {
    timestamps[field] = validIsoOrNull(input[field]);
    if (timestamps[field] === undefined) {
      return { ok: false, error: `Waktu ${field} tidak valid.` };
    }
  }

  if (!id) return { ok: false, error: 'ID sesi Mode Kerja VBoost tidak valid.' };
  if (!PLATFORM_IDS.includes(platform)) return { ok: false, error: 'Platform VBoost tidak dikenal.' };
  if (!ACTION_IDS.includes(action)) return { ok: false, error: 'Jenis aksi VBoost tidak dikenal.' };
  if (!title) return { ok: false, error: 'Judul/target tugas wajib diisi (maksimal 240 karakter).' };
  if (targetUrl === null || (targetUrl && !isSafeHttpUrl(targetUrl))) {
    return { ok: false, error: 'URL target hanya boleh memakai http:// atau https:// yang valid.' };
  }
  if ([linkedAccount, instruction, proofNote, rejectionReason, notes].some((value) => value === null)) {
    return { ok: false, error: 'Salah satu teks sesi terlalu panjang atau tidak valid.' };
  }
  if (!STATUS_IDS.includes(status)) return { ok: false, error: 'Status Mode Kerja VBoost tidak dikenal.' };
  if (!PROOF_TYPE_IDS.includes(proofType)) return { ok: false, error: 'Jenis bukti tidak dikenal.' };
  if (typeof proofRequired !== 'boolean') return { ok: false, error: 'Pilihan bukti wajib tidak valid.' };
  if (proofRequired && proofType === 'none') {
    return { ok: false, error: 'Bila bukti wajib, pilih catatan, screenshot, atau salah satunya.' };
  }
  if (rewardUsd === null) {
    return { ok: false, error: 'Reward USD harus berupa angka tidak negatif dengan maksimal 6 angka desimal efektif.' };
  }
  if (slotsRemaining === undefined || slotsTotal === undefined) {
    return { ok: false, error: 'Slot tersisa/total harus berupa bilangan bulat tidak negatif.' };
  }
  if (slotsRemaining !== null && slotsTotal !== null && slotsRemaining > slotsTotal) {
    return { ok: false, error: 'Slot tersisa tidak boleh lebih besar dari total slot.' };
  }
  if (durationSeconds === undefined) {
    return { ok: false, error: 'Durasi harus berupa bilangan bulat detik yang valid.' };
  }
  if (!screenshotResult.ok) return screenshotResult;

  const sourceUrl = VBOOST_PLATFORMS[platform].cabinetUrl;
  if (input.sourceUrl !== undefined && input.sourceUrl !== null && input.sourceUrl !== ''
    && input.sourceUrl !== sourceUrl) {
    return { ok: false, error: 'URL sumber harus bagian cabinet yang sesuai dengan platform.' };
  }

  const session = {
    id,
    platform,
    action,
    title,
    targetUrl: targetUrl || '',
    sourceUrl,
    linkedAccount: linkedAccount || '',
    instruction: instruction || '',
    rewardUsd,
    slotsRemaining,
    slotsTotal,
    durationSeconds,
    proofRequired,
    proofType,
    status,
    proofNote: proofNote || '',
    proofScreenshot: screenshotResult.screenshot,
    rejectionReason: rejectionReason || '',
    notes: notes || '',
    startedAt: timestamps.startedAt,
    proofReadyAt: timestamps.proofReadyAt,
    submittedAt: timestamps.submittedAt,
    reviewAt: timestamps.reviewAt,
    paidAt: timestamps.paidAt,
    rejectedAt: timestamps.rejectedAt,
    appealAt: timestamps.appealAt,
    createdAt: timestamps.createdAt || now,
    updatedAt: timestamps.updatedAt || timestamps.createdAt || now
  };

  if (['proof_ready', 'submitted', 'in_review', 'paid'].includes(status)
    && !hasRequiredProof(session)) {
    return { ok: false, error: 'Status tersebut memerlukan bukti yang sesuai sebelum dapat disimpan.' };
  }
  if (['rejected', 'appeal'].includes(status) && !session.rejectionReason) {
    return { ok: false, error: 'Status Rejected/Appeal memerlukan alasan penolakan dari cabinet.' };
  }

  return { ok: true, session };
}

export function validateVBoostWorkState(input) {
  if (!isPlainObject(input) || !hasOnlyFields(input, STATE_FIELDS)) {
    return { ok: false, error: 'Format data Mode Kerja VBoost tidak valid.' };
  }
  if (input.version !== VBOOST_WORK_VERSION) {
    return { ok: false, error: 'Versi data Mode Kerja VBoost tidak didukung.' };
  }
  const payoutTargetUsd = parseUsd(input.payoutTargetUsd ?? 0);
  if (payoutTargetUsd === null) {
    return { ok: false, error: 'Target payout USD tidak valid.' };
  }
  if (!Array.isArray(input.sessions) || input.sessions.length > MAX_SESSIONS) {
    return { ok: false, error: 'Daftar sesi Mode Kerja VBoost tidak valid atau terlalu banyak.' };
  }
  const sessions = [];
  const ids = new Set();
  for (const item of input.sessions) {
    const result = validateSession(item);
    if (!result.ok) return result;
    if (ids.has(result.session.id)) {
      return { ok: false, error: 'Ditemukan ID sesi Mode Kerja VBoost yang duplikat.' };
    }
    ids.add(result.session.id);
    sessions.push(result.session);
  }
  return {
    ok: true,
    state: {
      version: VBOOST_WORK_VERSION,
      payoutTargetUsd,
      sessions
    }
  };
}

function storageError(error) {
  return {
    ok: false,
    error: error || 'Penyimpanan browser penuh atau tidak tersedia. Perubahan Mode Kerja VBoost dibatalkan agar data lama tidak hilang.'
  };
}

function preserveCorruptRaw() {
  if (!corruptRawPending || corruptBackupSaved) return { ok: true };
  try {
    const existing = localStorage.getItem(VBOOST_WORK_CORRUPT_BACKUP_KEY);
    if (existing === corruptRawPending) {
      corruptBackupSaved = true;
      return { ok: true, backupKey: VBOOST_WORK_CORRUPT_BACKUP_KEY };
    }
    const backupKey = existing
      ? `${VBOOST_WORK_CORRUPT_BACKUP_KEY}_${new Date().toISOString().replace(/[:.]/g, '-')}`
      : VBOOST_WORK_CORRUPT_BACKUP_KEY;
    localStorage.setItem(backupKey, corruptRawPending);
    if (localStorage.getItem(backupKey) !== corruptRawPending) {
      return storageError('Data Mode Kerja VBoost yang rusak belum dapat disalin ke cadangan, jadi data utama tidak ditimpa.');
    }
    corruptBackupSaved = true;
    return { ok: true, backupKey };
  } catch {
    return storageError('Data Mode Kerja VBoost yang rusak belum dapat disalin ke cadangan, jadi data utama tidak ditimpa.');
  }
}

function persist(candidate = state) {
  const preserved = preserveCorruptRaw();
  if (!preserved.ok) return preserved;

  let previousRaw = null;
  try {
    previousRaw = localStorage.getItem(VBOOST_WORK_STORAGE_KEY);
  } catch {
    previousRaw = null;
  }

  try {
    const serialized = JSON.stringify(candidate);
    localStorage.setItem(VBOOST_WORK_STORAGE_KEY, serialized);
    if (localStorage.getItem(VBOOST_WORK_STORAGE_KEY) !== serialized) {
      throw new Error('Verifikasi penulisan localStorage gagal.');
    }
    corruptRawPending = null;
    corruptBackupSaved = false;
    return { ok: true };
  } catch (err) {
    console.error('Gagal menyimpan Mode Kerja VBoost:', err);
    if (previousRaw !== null) {
      try {
        if (localStorage.getItem(VBOOST_WORK_STORAGE_KEY) !== previousRaw) {
          localStorage.setItem(VBOOST_WORK_STORAGE_KEY, previousRaw);
        }
      } catch {
        // State memori tetap di-rollback oleh transact().
      }
    }
    return storageError();
  }
}

function transact(mutator) {
  const snapshot = clone(state);
  let result;
  try {
    result = mutator();
  } catch (err) {
    state = snapshot;
    console.error('Mutasi Mode Kerja VBoost gagal:', err);
    return { ok: false, error: 'Perubahan Mode Kerja VBoost gagal diproses dan telah dibatalkan.' };
  }
  if (!result?.ok) {
    state = snapshot;
    return result || { ok: false, error: 'Perubahan Mode Kerja VBoost gagal diproses dan telah dibatalkan.' };
  }
  const saved = persist(state);
  if (!saved.ok) {
    state = snapshot;
    return saved;
  }
  return result;
}

export function initVBoostWorkStorage() {
  storageWarning = null;
  corruptRawPending = null;
  corruptBackupSaved = false;

  let raw;
  try {
    raw = localStorage.getItem(VBOOST_WORK_STORAGE_KEY);
  } catch (err) {
    console.warn('Penyimpanan Mode Kerja VBoost tidak dapat dibaca:', err);
    state = createEmptyState();
    storageWarning = 'Penyimpanan Mode Kerja VBoost tidak dapat dibaca. Data lama tidak diubah; perubahan mungkin tidak dapat disimpan.';
    return state;
  }

  if (!raw) {
    state = createEmptyState();
    const saved = persist(state);
    if (!saved.ok) storageWarning = saved.error;
    return state;
  }

  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  const result = parsed
    ? validateVBoostWorkState(parsed)
    : { ok: false, error: 'JSON Mode Kerja VBoost rusak.' };

  if (!result.ok) {
    corruptRawPending = raw;
    state = createEmptyState();
    const preserved = preserveCorruptRaw();
    storageWarning = preserved.ok
      ? `Data Mode Kerja VBoost lama tidak valid (${result.error}) Isi mentahnya sudah disalin ke cadangan browser dan belum ditimpa.`
      : `Data Mode Kerja VBoost lama tidak valid (${result.error}) ${preserved.error}`;
    return state;
  }

  state = result.state;
  if (JSON.stringify(state) !== raw) {
    const saved = persist(state);
    if (!saved.ok) storageWarning = saved.error;
  }
  return state;
}

export function getVBoostWorkWarning() {
  return storageWarning;
}

export function getVBoostWorkState() {
  return clone(state);
}

export function getVBoostWorkSessions() {
  return clone(state.sessions);
}

export function getVBoostWorkSession(id) {
  const session = state.sessions.find((item) => item.id === id);
  return session ? clone(session) : null;
}

function activeDuplicateKey(session) {
  return [
    session.platform,
    session.action,
    session.title.trim().toLowerCase(),
    session.targetUrl.trim().toLowerCase(),
    session.rewardUsd
  ].join('::');
}

export function addVBoostWorkSession(input = {}) {
  const now = new Date().toISOString();
  const candidate = {
    ...input,
    id: generateId(),
    status: 'queued',
    proofNote: input.proofNote || '',
    proofScreenshot: input.proofScreenshot || null,
    rejectionReason: '',
    startedAt: null,
    proofReadyAt: null,
    submittedAt: null,
    reviewAt: null,
    paidAt: null,
    rejectedAt: null,
    appealAt: null,
    createdAt: now,
    updatedAt: now
  };
  const validated = validateSession(candidate);
  if (!validated.ok) return validated;
  if (state.sessions.length >= MAX_SESSIONS) {
    return { ok: false, error: 'Jumlah sesi Mode Kerja VBoost sudah mencapai batas lokal.' };
  }
  const duplicate = state.sessions.some((session) => (
    session.status !== 'paid'
    && session.status !== 'rejected'
    && activeDuplicateKey(session) === activeDuplicateKey(validated.session)
  ));
  if (duplicate) {
    return { ok: false, error: 'Tugas aktif yang sama sudah ada di antrean Mode Kerja VBoost.' };
  }

  return transact(() => {
    state.sessions.unshift(validated.session);
    return { ok: true, session: clone(validated.session) };
  });
}

export function updateVBoostWorkSession(id, patch = {}) {
  const index = state.sessions.findIndex((session) => session.id === id);
  if (index < 0) return { ok: false, error: 'Sesi Mode Kerja VBoost tidak ditemukan.' };
  if (!isPlainObject(patch)) return { ok: false, error: 'Perubahan sesi tidak valid.' };

  const current = state.sessions[index];
  if (current.status === 'paid') {
    const allowed = Object.keys(patch).every((field) => field === 'notes');
    if (!allowed) {
      return { ok: false, error: 'Sesi Paid terkunci; hanya catatan pribadi yang dapat diubah.' };
    }
  }

  const candidate = { ...clone(current) };
  for (const field of EDITABLE_FIELDS) {
    if (field in patch) candidate[field] = patch[field];
  }
  if ('notes' in patch) candidate.notes = patch.notes;
  candidate.sourceUrl = VBOOST_PLATFORMS[candidate.platform]?.cabinetUrl || candidate.sourceUrl;
  candidate.updatedAt = new Date().toISOString();

  const validated = validateSession(candidate);
  if (!validated.ok) return validated;

  return transact(() => {
    state.sessions[index] = validated.session;
    return { ok: true, session: clone(validated.session) };
  });
}

export function deleteVBoostWorkSession(id) {
  const index = state.sessions.findIndex((session) => session.id === id);
  if (index < 0) return { ok: false, error: 'Sesi Mode Kerja VBoost tidak ditemukan.' };
  return transact(() => {
    const [removed] = state.sessions.splice(index, 1);
    return { ok: true, session: clone(removed) };
  });
}

export function transitionVBoostWorkSession(id, nextStatus, options = {}) {
  const index = state.sessions.findIndex((session) => session.id === id);
  if (index < 0) return { ok: false, error: 'Sesi Mode Kerja VBoost tidak ditemukan.' };
  if (!STATUS_IDS.includes(nextStatus)) return { ok: false, error: 'Status tujuan tidak dikenal.' };

  const current = clone(state.sessions[index]);
  const allowed = ALLOWED_TRANSITIONS[current.status] || [];
  if (!allowed.includes(nextStatus)) {
    return {
      ok: false,
      error: `Status ${VBOOST_STATUSES[current.status]} tidak dapat langsung berubah menjadi ${VBOOST_STATUSES[nextStatus]}.`
    };
  }

  const now = new Date().toISOString();
  const candidate = { ...current, status: nextStatus, updatedAt: now };

  if (current.status === 'queued' && nextStatus === 'in_progress') {
    if (!options.confirmedStarted) {
      return { ok: false, error: 'Konfirmasi bahwa Anda sudah menekan Start/Visit sendiri di cabinet VBoost.' };
    }
    candidate.startedAt = now;
  }

  if (current.status === 'in_progress' && nextStatus === 'proof_ready') {
    if (!options.confirmedManual) {
      return { ok: false, error: 'Konfirmasi bahwa tugas sudah dikerjakan manual di aplikasi/situs resmi.' };
    }
    if ('proofNote' in options) candidate.proofNote = options.proofNote;
    if ('proofScreenshot' in options) candidate.proofScreenshot = options.proofScreenshot;
    candidate.proofReadyAt = now;
  }

  if (current.status === 'proof_ready' && nextStatus === 'submitted') {
    if (!options.confirmedSubmitted) {
      return { ok: false, error: 'Konfirmasi bahwa bukti sudah Anda kirim sendiri di cabinet VBoost.' };
    }
    candidate.submittedAt = now;
  }

  if (nextStatus === 'in_review') candidate.reviewAt = now;
  if (nextStatus === 'paid') candidate.paidAt = now;
  if (nextStatus === 'rejected') {
    const reason = cleanText(options.rejectionReason || current.rejectionReason, 1000);
    if (!reason) {
      return { ok: false, error: 'Isi alasan penolakan yang tampil di cabinet agar appeal dapat disiapkan.' };
    }
    candidate.rejectionReason = reason;
    candidate.rejectedAt = now;
  }
  if (current.status === 'rejected' && nextStatus === 'appeal') {
    if (!options.confirmedAppeal) {
      return { ok: false, error: 'Konfirmasi bahwa appeal sudah Anda ajukan sendiri di cabinet VBoost.' };
    }
    candidate.appealAt = now;
  }
  if (current.status === 'rejected' && nextStatus === 'queued') {
    candidate.startedAt = null;
    candidate.proofReadyAt = null;
    candidate.submittedAt = null;
    candidate.reviewAt = null;
    candidate.rejectedAt = null;
    candidate.appealAt = null;
  }

  const validated = validateSession(candidate);
  if (!validated.ok) return validated;

  return transact(() => {
    state.sessions[index] = validated.session;
    return { ok: true, session: clone(validated.session) };
  });
}

export function setVBoostPayoutTarget(value) {
  const payoutTargetUsd = parseUsd(value);
  if (payoutTargetUsd === null) {
    return { ok: false, error: 'Target payout harus berupa angka USD tidak negatif.' };
  }
  return transact(() => {
    state.payoutTargetUsd = payoutTargetUsd;
    return { ok: true, payoutTargetUsd };
  });
}

function sumUsd(sessions) {
  const total = sessions.reduce((sum, session) => sum + (Number(session.rewardUsd) || 0), 0);
  return Math.round(total * 1_000_000) / 1_000_000;
}

export function summarizeVBoostWork(sessions = state.sessions, payoutTargetUsd = state.payoutTargetUsd) {
  const counts = Object.fromEntries(STATUS_IDS.map((status) => [status, 0]));
  for (const session of sessions) {
    if (session.status in counts) counts[session.status] += 1;
  }
  const byStatus = (statuses) => sessions.filter((session) => statuses.includes(session.status));
  const paidUsd = sumUsd(byStatus(['paid']));
  const target = parseUsd(payoutTargetUsd) ?? 0;
  return {
    total: sessions.length,
    counts,
    queuedUsd: sumUsd(byStatus(['queued'])),
    activeUsd: sumUsd(byStatus(['in_progress', 'proof_ready'])),
    submittedUsd: sumUsd(byStatus(['submitted', 'in_review', 'appeal'])),
    paidUsd,
    rejectedUsd: sumUsd(byStatus(['rejected'])),
    payoutTargetUsd: target,
    payoutProgressPercent: target > 0 ? Math.min(100, Math.round((paidUsd / target) * 1000) / 10) : 0,
    payoutRemainingUsd: Math.max(0, Math.round((target - paidUsd) * 1_000_000) / 1_000_000)
  };
}

const STATUS_PRIORITY = {
  proof_ready: 0,
  in_progress: 1,
  queued: 2,
  submitted: 3,
  in_review: 4,
  appeal: 5,
  rejected: 6,
  paid: 7
};

export function sortVBoostWorkSessions(sessions = state.sessions) {
  return [...sessions].sort((a, b) => {
    const priorityDiff = (STATUS_PRIORITY[a.status] ?? 99) - (STATUS_PRIORITY[b.status] ?? 99);
    if (priorityDiff !== 0) return priorityDiff;
    if (a.status === 'queued' && b.status === 'queued') {
      const rewardDiff = (Number(b.rewardUsd) || 0) - (Number(a.rewardUsd) || 0);
      if (rewardDiff !== 0) return rewardDiff;
      const aSlots = a.slotsRemaining === null || a.slotsRemaining === undefined
        ? Number.POSITIVE_INFINITY : a.slotsRemaining;
      const bSlots = b.slotsRemaining === null || b.slotsRemaining === undefined
        ? Number.POSITIVE_INFINITY : b.slotsRemaining;
      if (aSlots !== bSlots) return aSlots - bSlots;
      return new Date(a.createdAt) - new Date(b.createdAt);
    }
    return new Date(a.updatedAt) - new Date(b.updatedAt);
  });
}

export function filterVBoostWorkSessions(sessions = state.sessions, filters = {}) {
  const platform = filters.platform || 'all';
  const status = filters.status || 'all';
  const query = String(filters.search || '').trim().toLowerCase();
  const filtered = sessions.filter((session) => {
    if (platform !== 'all' && session.platform !== platform) return false;
    if (status !== 'all' && session.status !== status) return false;
    if (query) {
      const haystack = [
        session.title,
        session.targetUrl,
        session.linkedAccount,
        session.instruction,
        session.notes,
        VBOOST_PLATFORMS[session.platform]?.label,
        VBOOST_ACTIONS[session.action],
        VBOOST_STATUSES[session.status]
      ].join(' ').toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
  return sortVBoostWorkSessions(filtered);
}

export function buildVBoostChecklist(session) {
  if (!session) return [];
  const status = session.status;
  const reached = (statuses) => statuses.includes(status);
  const startLabel = session.platform === 'surfing'
    ? 'Tekan Visit sendiri di cabinet VBoost'
    : 'Tekan Start sendiri di cabinet VBoost';
  const workLabel = session.platform === 'surfing'
    ? `Kunjungi situs manual, tunggu ${session.durationSeconds || 'durasi yang tampil'} detik, lalu selesaikan captcha keluar sendiri`
    : 'Kerjakan manual di aplikasi/situs resmi dengan akun tertaut yang benar';
  const proofLabel = session.proofRequired
    ? `Siapkan ${VBOOST_PROOF_TYPES[session.proofType].toLowerCase()} sebagai bukti`
    : 'Catat bukti bila cabinet memintanya';
  return [
    {
      id: 'start',
      label: startLabel,
      done: reached(['in_progress', 'proof_ready', 'submitted', 'in_review', 'paid', 'rejected', 'appeal']),
      current: status === 'queued'
    },
    {
      id: 'manual-work',
      label: workLabel,
      done: reached(['proof_ready', 'submitted', 'in_review', 'paid', 'rejected', 'appeal']),
      current: status === 'in_progress'
    },
    {
      id: 'proof',
      label: proofLabel,
      done: reached(['submitted', 'in_review', 'paid', 'rejected', 'appeal'])
        || (status === 'proof_ready' && hasRequiredProof(session)),
      current: status === 'in_progress' || status === 'proof_ready'
    },
    {
      id: 'submit',
      label: 'Kirim bukti sendiri di cabinet VBoost',
      done: reached(['submitted', 'in_review', 'paid', 'rejected', 'appeal']),
      current: status === 'proof_ready'
    },
    {
      id: 'review',
      label: 'Pantau In review, Paid, Rejected, atau appeal di History & appeals',
      done: status === 'paid',
      current: reached(['submitted', 'in_review', 'rejected', 'appeal'])
    }
  ];
}

function inferPlatformFromUrl(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'vboost.io') {
      if (parsed.pathname.startsWith('/cabinet/social/ig')) return 'instagram';
      if (parsed.pathname.startsWith('/cabinet/social/tt')) return 'tiktok';
      if (parsed.pathname.startsWith('/cabinet/social/tg')) return 'telegram';
      if (parsed.pathname.startsWith('/cabinet/social/yt')) return 'youtube';
      if (parsed.pathname.startsWith('/cabinet/surf')) return 'surfing';
      if (parsed.pathname.startsWith('/cabinet/tasks/other')) return 'other';
      return null;
    }
    if (host.endsWith('instagram.com')) return 'instagram';
    if (host.endsWith('tiktok.com')) return 'tiktok';
    if (host === 't.me' || host.endsWith('telegram.org') || host.endsWith('telegram.me')) return 'telegram';
    if (host.endsWith('youtube.com') || host === 'youtu.be') return 'youtube';
  } catch {
    return null;
  }
  return null;
}

function detectPlatform(text, urls) {
  for (const url of urls) {
    const fromUrl = inferPlatformFromUrl(url);
    if (fromUrl) return fromUrl;
  }
  const lower = text.toLowerCase();
  if (/\binstagram\b|\big\b/.test(lower)) return 'instagram';
  if (/\btiktok\b|\btt\b/.test(lower)) return 'tiktok';
  if (/\btelegram\b|\btg\b/.test(lower)) return 'telegram';
  if (/\byoutube\b|\byt\b/.test(lower)) return 'youtube';
  if (/\bsurfing\b|\bsurf\b|auto-surf|website visit|kunjungi situs/.test(lower)) return 'surfing';
  if (/other tasks|tugas manual|registrasi|register|install|review aplikasi/.test(lower)) return 'other';
  return 'other';
}

function detectAction(text, platform) {
  const lower = text.toLowerCase();
  const patterns = [
    ['subscribe', /\bsubscribers?\b|\bsubscribe\b|berlangganan/],
    ['join', /\bjoin\b|\bmembers?\b|gabung|bergabung/],
    ['reaction', /\breactions?\b|reaksi/],
    ['comment', /\bcomments?\b|komentar|berkomentar/],
    ['follow', /\bfollow(?:ers?)?\b|mengikuti|ikuti akun/],
    ['like', /\blikes?\b|suka|menyukai/],
    ['view', /\bviews?\b|tonton|menonton|watch/],
    ['register', /\bregister\b|registrasi|daftar|sign up/],
    ['review', /\breview\b|ulasan|beri ulasan/],
    ['install', /\binstall\b|pasang aplikasi|unduh aplikasi/],
    ['visit', /\bvisit\b|kunjungi|surfing|surf/]
  ];
  for (const [action, pattern] of patterns) {
    if (pattern.test(lower)) return action;
  }
  if (platform === 'surfing') return 'visit';
  if (platform === 'telegram') return 'join';
  if (platform === 'other') return 'manual';
  return 'manual';
}

function cleanTitleCandidate(line) {
  return line
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\$\s*\d+(?:[.,]\d+)?/g, '')
    .replace(/\b\d+\s*\/\s*\d+\b/g, '')
    .replace(/\b(start|visit|hot|captcha on exit)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[-–—|:•]+|[-–—|:•]+$/g, '')
    .trim();
}

export function parseVBoostTaskText(textInput) {
  const text = String(textInput || '').slice(0, 10000);
  const warnings = [];
  const urls = [...text.matchAll(/https?:\/\/[^\s<>"']+/gi)]
    .map((match) => match[0].replace(/[),.;]+$/, ''))
    .filter((url) => isSafeHttpUrl(url));
  const platform = detectPlatform(text, urls);
  const action = detectAction(text, platform);
  const cabinetUrl = VBOOST_PLATFORMS[platform].cabinetUrl;
  const targetUrl = urls.find((url) => {
    try {
      return new URL(url).hostname.replace(/^www\./, '') !== 'vboost.io';
    } catch {
      return false;
    }
  }) || '';

  let rewardUsd = 0;
  const rewardMatch = text.match(/\$\s*(\d+(?:[.,]\d+)?)/)
    || text.match(/(\d+(?:[.,]\d+)?)\s*USD\b/i)
    || text.match(/USD\s*(\d+(?:[.,]\d+)?)/i);
  if (rewardMatch) {
    rewardUsd = parseUsd(rewardMatch[1]) ?? 0;
  } else {
    warnings.push('Reward USD belum terbaca; isi manual dari kartu cabinet.');
  }

  let slotsRemaining = null;
  let slotsTotal = null;
  const textWithoutUrls = text.replace(/https?:\/\/\S+/gi, ' ');
  const slotMatch = textWithoutUrls.match(/\b(\d{1,9})\s*(?:\/|of|dari)\s*(\d{1,9})\b/i);
  if (slotMatch) {
    const remaining = Number(slotMatch[1]);
    const total = Number(slotMatch[2]);
    if (remaining <= total) {
      slotsRemaining = remaining;
      slotsTotal = total;
    } else {
      warnings.push('Format slot terbaca tidak masuk akal; periksa sisa/total secara manual.');
    }
  }

  const durationMatch = text.match(/\b(\d{1,5})\s*(?:s|sec|secs|seconds?|detik)\b/i);
  const durationSeconds = durationMatch ? Number(durationMatch[1]) : null;

  const linkedMatch = text.match(/(?:linked account|account|akun tertaut|akun)\s*[:\-]\s*([^\n\r]+)/i);
  const linkedAccount = linkedMatch ? linkedMatch[1].trim().slice(0, 80) : '';

  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const titleCandidates = lines
    .map(cleanTitleCandidate)
    .filter((line) => line.length >= 3)
    .filter((line) => !/^(instagram|tiktok|telegram|youtube|surfing|other tasks)$/i.test(line))
    .filter((line) => !/^(likes?|follow|comments?|join|reaction|views?|subscribers?|visit|start)$/i.test(line));
  const usernameMatch = text.match(/@[A-Za-z0-9._-]{2,}/);
  let title = titleCandidates.sort((a, b) => b.length - a.length)[0] || '';
  if (!title && usernameMatch) title = usernameMatch[0];
  if (!title && targetUrl) {
    try {
      title = new URL(targetUrl).hostname.replace(/^www\./, '');
    } catch {
      title = '';
    }
  }
  if (!title) {
    title = `${VBOOST_ACTIONS[action]} ${VBOOST_PLATFORMS[platform].label}`;
    warnings.push('Judul/target belum terbaca jelas; periksa pratinjau sebelum menyimpan.');
  }
  title = title.slice(0, 240);

  const mentionsScreenshot = /screenshot|tangkapan layar/i.test(text);
  const proofRequired = platform === 'instagram' || mentionsScreenshot;
  const proofType = proofRequired
    ? 'screenshot'
    : platform === 'surfing'
      ? 'none'
      : 'note_or_screenshot';

  if (!targetUrl && platform !== 'surfing' && platform !== 'other') {
    warnings.push('URL target belum terbaca; Anda tetap dapat membuka tugas dari cabinet dan mengisi URL manual bila tampil setelah Start.');
  }
  if (platform === 'instagram') {
    warnings.push('Instagram memerlukan screenshot bukti menurut petunjuk cabinet.');
  }
  if (platform === 'telegram') {
    warnings.push('Telegram: jangan keluar terlalu cepat karena reward dapat dibatalkan.');
  }
  if (platform === 'surfing') {
    warnings.push('Surfing: satu kunjungan aktif, tunggu timer, dan selesaikan captcha keluar sendiri.');
  }

  return {
    draft: {
      platform,
      action,
      title,
      targetUrl,
      sourceUrl: cabinetUrl,
      linkedAccount,
      instruction: text.trim().slice(0, 2000),
      rewardUsd,
      slotsRemaining,
      slotsTotal,
      durationSeconds,
      proofRequired,
      proofType,
      notes: ''
    },
    detected: {
      platform,
      action,
      rewardUsd,
      slotsRemaining,
      slotsTotal,
      durationSeconds,
      targetUrl,
      sourceUrl: cabinetUrl
    },
    warnings
  };
}

export function exportVBoostWorkJson() {
  return JSON.stringify({
    app: 'vboost-work',
    version: VBOOST_WORK_VERSION,
    exportedAt: new Date().toISOString(),
    state: clone(state)
  }, null, 2);
}

export function importVBoostWorkJson(text) {
  if (typeof text !== 'string' || text.length > MAX_IMPORT_TEXT_LENGTH) {
    return { ok: false, error: 'File backup Mode Kerja VBoost terlalu besar atau tidak valid.' };
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'File backup Mode Kerja VBoost bukan JSON yang valid.' };
  }
  if (!isPlainObject(parsed)
    || !hasOnlyFields(parsed, ['app', 'version', 'exportedAt', 'state'])
    || parsed.app !== 'vboost-work'
    || parsed.version !== VBOOST_WORK_VERSION
    || validIsoOrNull(parsed.exportedAt) === undefined) {
    return { ok: false, error: 'File ini bukan backup Mode Kerja VBoost yang didukung.' };
  }
  const validated = validateVBoostWorkState(parsed.state);
  if (!validated.ok) return validated;

  return transact(() => {
    state = validated.state;
    return { ok: true, count: state.sessions.length };
  });
}

/**
 * VBOOST AI ASSISTANT — Task Manager Lokal Tahap 2B
 *
 * Mesin ini adalah pengelola tugas lokal berbasis aturan untuk instruksi
 * bahasa Indonesia. Ia BUKAN model AI dan tidak terhubung ke API AI mana pun.
 * Antarmuka analyzeInstruction() disiapkan sebagai batas arsitektur agar
 * penyedia AI sungguhan dapat ditambahkan kelak setelah ada persetujuan,
 * kredensial aman, dan kebijakan privasi yang jelas.
 *
 * Batas keamanan:
 * - Tidak melakukan Like/Follow otomatis.
 * - Tidak mengubah status tugas.
 * - Penambahan tugas hanya berupa usulan dan wajib dikonfirmasi pengguna.
 * - Estimasi reward hanya dihitung dari data tugas/pengaturan yang tersedia.
 */

import { PLATFORM_LIST, PLATFORMS, REWARD_UNITS } from './config.js';
import { parseBulkTaskText } from './linkParser.js';

export const TASK_MANAGER_ENGINE_INFO = Object.freeze({
  id: 'local-rule-based-v1',
  label: 'Task Manager Lokal Berbasis Aturan',
  mode: 'local-rule-based',
  realAiConnected: false,
  requiresNetwork: false,
  performsSocialActions: false
});

export const TASK_MANAGER_EXAMPLES = Object.freeze([
  'Buat antrean tugas yang belum selesai, dahulukan yang sedang dikerjakan lalu reward terbesar.',
  'Kelompokkan tugas pending berdasarkan platform dan jenis Like/Follow.',
  'Ringkas tugas saya dan hitung estimasi reward yang belum selesai.',
  'Tampilkan 5 tugas YouTube dan Instagram yang belum selesai, Like dulu.'
]);

const PLATFORM_ALIASES = [
  ['youtube', ['youtube', 'you tube', 'yt']],
  ['instagram', ['instagram', 'insta', 'ig']],
  ['tiktok', ['tiktok', 'tik tok', 'tt']],
  ['threads', ['threads', 'thread']]
];

const STRATEGY_LABELS = {
  balanced: 'Seimbang: selesaikan yang sedang berjalan, kelompokkan platform, lalu tugas terlama',
  reward_desc: 'Reward terbesar dalam satuan yang sama',
  oldest: 'Tugas terlama lebih dulu',
  newest: 'Tugas terbaru lebih dulu',
  platform_group: 'Kelompok platform agar tidak sering berpindah aplikasi',
  like_first: 'Like lebih dulu',
  follow_first: 'Follow lebih dulu'
};

function extractInstructionUrls(text) {
  const matches = String(text || '').match(
    /(?:https?:\/\/[^\s<>"')\]}]+|(?:www\.)?(?:youtube\.com|youtu\.be|instagram\.com|tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com|threads\.net|threads\.com)\/[^\s<>"')\]}]*)/gi
  ) || [];
  return matches.map((url) => url.replace(/[.,;!?]+$/, ''));
}

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function includesPhrase(text, phrases) {
  return phrases.some((phrase) => {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(text);
  });
}

function emptyRewardTotals() {
  return Object.fromEntries(REWARD_UNITS.map((unit) => [unit, 0]));
}

function addReward(totals, unit, amount) {
  if (!REWARD_UNITS.includes(unit)) return;
  const value = Number(amount);
  if (Number.isFinite(value)) totals[unit] += value;
}

function taskUnit(task, settings) {
  return REWARD_UNITS.includes(task?.rewardUnit)
    ? task.rewardUnit
    : (REWARD_UNITS.includes(settings?.rewardUnit) ? settings.rewardUnit : 'Poin');
}

function dateTime(value) {
  const parsed = Date.parse(value || '');
  return Number.isNaN(parsed) ? 0 : parsed;
}

function detectPlatforms(text) {
  return PLATFORM_ALIASES
    .filter(([, aliases]) => includesPhrase(text, aliases))
    .map(([platformId]) => platformId);
}

function detectActions(text) {
  const actions = [];
  if (includesPhrase(text, ['like', 'sukai', 'menyukai'])) actions.push('like');
  if (includesPhrase(text, ['follow', 'ikuti', 'mengikuti', 'subscribe', 'berlangganan'])) actions.push('follow');
  return actions;
}

function detectStatuses(text) {
  if (includesPhrase(text, ['belum selesai', 'belum tuntas', 'aktif', 'masih berjalan'])) {
    return ['pending', 'in_progress'];
  }
  const statuses = [];
  if (includesPhrase(text, ['pending', 'menunggu', 'belum dikerjakan', 'belum mulai'])) statuses.push('pending');
  if (includesPhrase(text, ['in progress', 'sedang dikerjakan', 'lagi dikerjakan', 'dalam proses', 'proses'])) {
    statuses.push('in_progress');
  }
  if (includesPhrase(text, ['completed', 'selesai', 'terverifikasi', 'sudah selesai'])) statuses.push('completed');
  return statuses;
}

function detectStrategy(text, actions) {
  if (includesPhrase(text, ['reward terbesar', 'reward tertinggi', 'bayaran terbesar', 'nilai terbesar', 'paling besar rewardnya'])) {
    return 'reward_desc';
  }
  if (includesPhrase(text, ['terlama', 'paling lama', 'yang lama dulu', 'tertua'])) return 'oldest';
  if (includesPhrase(text, ['terbaru', 'paling baru', 'yang baru dulu'])) return 'newest';
  if (includesPhrase(text, ['like dulu', 'like terlebih dahulu', 'dahulukan like'])) return 'like_first';
  if (includesPhrase(text, ['follow dulu', 'follow terlebih dahulu', 'dahulukan follow'])) return 'follow_first';
  if (includesPhrase(text, ['berdasarkan platform', 'kelompok platform', 'per platform', 'platform dulu'])) {
    return 'platform_group';
  }
  if (actions.length === 1 && includesPhrase(text, ['dulu', 'terlebih dahulu', 'dahulukan'])) {
    return actions[0] === 'like' ? 'like_first' : 'follow_first';
  }
  return 'balanced';
}

function detectLimit(text) {
  const match = text.match(/\b(\d{1,3})\s*(?:tugas|antrean|teratas|pertama)\b/);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? Math.min(value, 100) : null;
}

function parseIndonesianNumber(raw) {
  const cleaned = String(raw || '').trim().toLowerCase().replace(/\s+/g, '');
  const multiplier = cleaned.endsWith('rb') || cleaned.endsWith('ribu')
    ? 1000
    : cleaned.endsWith('jt') || cleaned.endsWith('juta')
      ? 1000000
      : 1;
  const numeric = cleaned.replace(/(rb|ribu|jt|juta)$/, '');
  let normalized = numeric;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(numeric)) {
    normalized = numeric.replace(/\./g, '').replace(',', '.');
  } else if (/^\d+,\d+$/.test(numeric)) {
    normalized = numeric.replace(',', '.');
  }
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? value * multiplier : null;
}

function detectExplicitReward(text) {
  const withoutUrls = text.replace(/https?:\/\/\S+/g, ' ');
  const matches = withoutUrls.matchAll(/(?:reward|hadiah|bayaran|senilai|sebesar)?\s*(rp\.?\s*)?(\d[\d.,]*(?:\s*(?:rb|ribu|jt|juta))?)\s*(poin|point|rupiah|rp|coin|koin)?\b/g);
  const match = [...matches].find((candidate) => (
    /(reward|hadiah|bayaran|senilai|sebesar|poin|point|rupiah|coin|koin|\brp\b)/.test(candidate[0])
  ));
  if (!match) return null;
  const amount = parseIndonesianNumber(match[2]);
  if (amount === null) return null;
  const unitText = match[3] || (match[1] ? 'rp' : null);
  const unit = unitText === 'poin' || unitText === 'point'
    ? 'Poin'
    : unitText === 'coin' || unitText === 'koin'
      ? 'Coin'
      : unitText === 'rp' || unitText === 'rupiah'
        ? 'Rp'
        : null;
  return { amount, unit };
}

function summarizeTasks(tasks, rewardEntries, settings) {
  const summary = {
    total: tasks.length,
    pending: 0,
    inProgress: 0,
    completed: 0,
    active: 0,
    like: 0,
    follow: 0,
    sampleCount: 0,
    completionRate: 0,
    estimatedActiveByUnit: emptyRewardTotals(),
    estimatedTotalByUnit: emptyRewardTotals(),
    earnedByUnit: emptyRewardTotals()
  };

  for (const task of tasks) {
    if (task.status === 'pending') summary.pending += 1;
    if (task.status === 'in_progress') summary.inProgress += 1;
    if (task.status === 'completed') summary.completed += 1;
    if (task.actionType === 'like') summary.like += 1;
    if (task.actionType === 'follow') summary.follow += 1;
    if (task.isSample) summary.sampleCount += 1;
    addReward(summary.estimatedTotalByUnit, taskUnit(task, settings), task.estimatedReward);
    if (task.status !== 'completed') {
      addReward(summary.estimatedActiveByUnit, taskUnit(task, settings), task.estimatedReward);
    }
  }

  if (Array.isArray(rewardEntries)) {
    for (const entry of rewardEntries) addReward(summary.earnedByUnit, entry.rewardUnit, entry.amount);
  } else {
    for (const task of tasks) {
      if (task.status === 'completed') addReward(summary.earnedByUnit, taskUnit(task, settings), task.actualReward);
    }
  }

  summary.active = summary.pending + summary.inProgress;
  summary.completionRate = summary.total > 0
    ? Math.round((summary.completed / summary.total) * 100)
    : 0;
  return summary;
}

function groupTasks(tasks, settings) {
  const byPlatform = PLATFORM_LIST.map((platform) => {
    const platformTasks = tasks.filter((task) => task.platformId === platform.id);
    const estimatedActiveByUnit = emptyRewardTotals();
    for (const task of platformTasks) {
      if (task.status !== 'completed') {
        addReward(estimatedActiveByUnit, taskUnit(task, settings), task.estimatedReward);
      }
    }
    return {
      platformId: platform.id,
      name: platform.name,
      total: platformTasks.length,
      pending: platformTasks.filter((task) => task.status === 'pending').length,
      inProgress: platformTasks.filter((task) => task.status === 'in_progress').length,
      completed: platformTasks.filter((task) => task.status === 'completed').length,
      like: platformTasks.filter((task) => task.actionType === 'like').length,
      follow: platformTasks.filter((task) => task.actionType === 'follow').length,
      estimatedActiveByUnit
    };
  });

  const byAction = ['like', 'follow'].map((actionType) => {
    const actionTasks = tasks.filter((task) => task.actionType === actionType);
    const estimatedActiveByUnit = emptyRewardTotals();
    for (const task of actionTasks) {
      if (task.status !== 'completed') {
        addReward(estimatedActiveByUnit, taskUnit(task, settings), task.estimatedReward);
      }
    }
    return {
      actionType,
      label: actionType === 'like' ? 'Like' : 'Follow',
      total: actionTasks.length,
      pending: actionTasks.filter((task) => task.status === 'pending').length,
      inProgress: actionTasks.filter((task) => task.status === 'in_progress').length,
      completed: actionTasks.filter((task) => task.status === 'completed').length,
      estimatedActiveByUnit
    };
  });

  return { byPlatform, byAction };
}

function compareOldest(a, b) {
  return dateTime(a.createdAt) - dateTime(b.createdAt)
    || String(a.id).localeCompare(String(b.id));
}

function compareNewest(a, b) {
  return dateTime(b.createdAt) - dateTime(a.createdAt)
    || String(a.id).localeCompare(String(b.id));
}

function buildQueue(tasks, { strategy, settings, limit }) {
  const platformActiveCounts = new Map();
  for (const task of tasks) {
    if (task.status !== 'completed') {
      platformActiveCounts.set(task.platformId, (platformActiveCounts.get(task.platformId) || 0) + 1);
    }
  }
  const platformOrder = [...PLATFORM_LIST]
    .sort((a, b) => (platformActiveCounts.get(b.id) || 0) - (platformActiveCounts.get(a.id) || 0)
      || a.name.localeCompare(b.name))
    .map((platform) => platform.id);
  const unitOrder = [
    settings?.rewardUnit,
    ...REWARD_UNITS.filter((unit) => unit !== settings?.rewardUnit)
  ].filter((unit, index, all) => REWARD_UNITS.includes(unit) && all.indexOf(unit) === index);

  const statusRank = (task) => task.status === 'in_progress' ? 0 : task.status === 'pending' ? 1 : 2;
  const actionRank = (task, preferred) => task.actionType === preferred ? 0 : 1;

  const sorted = [...tasks].sort((a, b) => {
    const statusDiff = statusRank(a) - statusRank(b);
    if (statusDiff !== 0) return statusDiff;

    if (strategy === 'reward_desc') {
      const unitDiff = unitOrder.indexOf(taskUnit(a, settings)) - unitOrder.indexOf(taskUnit(b, settings));
      if (unitDiff !== 0) return unitDiff;
      const rewardDiff = (Number(b.estimatedReward) || 0) - (Number(a.estimatedReward) || 0);
      if (rewardDiff !== 0) return rewardDiff;
      return compareOldest(a, b);
    }
    if (strategy === 'oldest') return compareOldest(a, b);
    if (strategy === 'newest') return compareNewest(a, b);
    if (strategy === 'like_first' || strategy === 'follow_first') {
      const preferred = strategy === 'like_first' ? 'like' : 'follow';
      const actionDiff = actionRank(a, preferred) - actionRank(b, preferred);
      if (actionDiff !== 0) return actionDiff;
      return compareOldest(a, b);
    }

    // balanced dan platform_group: kurangi perpindahan aplikasi, lalu
    // kerjakan tugas yang paling lama menunggu di dalam platform tersebut.
    const platformDiff = platformOrder.indexOf(a.platformId) - platformOrder.indexOf(b.platformId);
    if (platformDiff !== 0) return platformDiff;
    return compareOldest(a, b);
  });

  const limited = limit ? sorted.slice(0, limit) : sorted;
  return limited.map((task, index) => {
    const reasons = [];
    if (task.status === 'in_progress') reasons.push('Sudah dimulai, selesaikan dan verifikasi lebih dulu');
    if (strategy === 'reward_desc') reasons.push('Diurutkan dari estimasi reward terbesar dalam satuan yang sama');
    if (strategy === 'oldest') reasons.push('Termasuk tugas yang paling lama menunggu');
    if (strategy === 'newest') reasons.push('Termasuk tugas yang paling baru ditambahkan');
    if (strategy === 'platform_group' || strategy === 'balanced') {
      reasons.push(`Dikelompokkan dengan tugas ${PLATFORMS[task.platformId]?.name || task.platformId} lain`);
    }
    if (strategy === 'like_first' && task.actionType === 'like') reasons.push('Like didahulukan sesuai instruksi');
    if (strategy === 'follow_first' && task.actionType === 'follow') reasons.push('Follow didahulukan sesuai instruksi');
    if (task.isSample) reasons.push('Data contoh, bukan tugas asli');
    return {
      rank: index + 1,
      task,
      reasons
    };
  });
}

function buildRecommendations({ summary, groups, queue, strategy }) {
  const recommendations = [];
  const next = queue.find((item) => item.task.status !== 'completed');

  if (summary.inProgress > 0) {
    recommendations.push(`Selesaikan ${summary.inProgress} tugas In Progress lebih dulu agar bukti dan reward tidak tertunda.`);
  }
  if (next) {
    recommendations.push(
      `Mulai dari antrean #${next.rank}: ${next.task.title}. Lakukan ${next.task.actionType === 'follow' ? 'Follow' : 'Like'} secara manual di aplikasi resmi, lalu isi bukti valid.`
    );
  }
  const largestPlatform = [...groups.byPlatform]
    .sort((a, b) => (b.pending + b.inProgress) - (a.pending + a.inProgress))[0];
  if (largestPlatform && largestPlatform.pending + largestPlatform.inProgress > 1) {
    recommendations.push(
      `Kerjakan tugas ${largestPlatform.name} dalam satu kelompok (${largestPlatform.pending + largestPlatform.inProgress} aktif) untuk mengurangi berpindah aplikasi.`
    );
  }
  if (strategy === 'reward_desc') {
    recommendations.push('Reward Poin, Rp, dan Coin tidak dibandingkan satu sama lain karena satuannya berbeda.');
  }
  if (summary.sampleCount > 0) {
    recommendations.push(`${summary.sampleCount} tugas masih berupa data contoh; hapus data contoh sebelum memakai ringkasan sebagai catatan asli.`);
  }
  if (summary.active === 0 && summary.total > 0) {
    recommendations.push('Tidak ada tugas aktif. Tambahkan tautan baru bila ingin membuat antrean berikutnya.');
  }
  if (summary.total === 0) {
    recommendations.push('Belum ada tugas tersimpan. Tempel tautan tugas untuk membuat antrean pertama.');
  }
  return recommendations;
}

/**
 * Menyusun ringkasan, kelompok, antrean, dan rekomendasi dari data yang ada.
 * Fungsi ini murni: tidak membaca/menulis localStorage dan tidak mengubah tugas.
 */
export function buildTaskManagerPlan({
  tasks = [],
  rewardEntries = null,
  settings = {},
  filters = {},
  strategy = 'balanced',
  limit = null
} = {}) {
  const safeTasks = Array.isArray(tasks) ? tasks.filter(Boolean) : [];
  const platformFilters = Array.isArray(filters.platforms) ? filters.platforms : [];
  const actionFilters = Array.isArray(filters.actions) ? filters.actions : [];
  const statusFilters = Array.isArray(filters.statuses) ? filters.statuses : [];

  const filteredTasks = safeTasks.filter((task) => {
    if (platformFilters.length > 0 && !platformFilters.includes(task.platformId)) return false;
    if (actionFilters.length > 0 && !actionFilters.includes(task.actionType)) return false;
    if (statusFilters.length > 0 && !statusFilters.includes(task.status)) return false;
    return true;
  });

  const summary = summarizeTasks(filteredTasks, rewardEntries, settings);
  const overallSummary = summarizeTasks(safeTasks, rewardEntries, settings);
  const groups = groupTasks(filteredTasks, settings);
  const queue = buildQueue(filteredTasks, { strategy, settings, limit });

  return {
    engine: TASK_MANAGER_ENGINE_INFO,
    filters: {
      platforms: platformFilters,
      actions: actionFilters,
      statuses: statusFilters
    },
    strategy,
    strategyLabel: STRATEGY_LABELS[strategy] || STRATEGY_LABELS.balanced,
    limit,
    summary,
    overallSummary,
    groups,
    queue,
    recommendations: buildRecommendations({ summary, groups, queue, strategy })
  };
}

function buildProposedTasks(text, normalized, { tasks, settings, actions }) {
  const urls = extractInstructionUrls(text);
  if (urls.length === 0) return { items: [], parsedResults: [], warnings: [] };

  const parsedResults = parseBulkTaskText(urls.join('\n'), {
    existingTasks: tasks,
    defaultLikeReward: settings.defaultLikeReward,
    defaultFollowReward: settings.defaultFollowReward
  });
  const explicitReward = detectExplicitReward(normalized);
  const warnings = [];
  const shouldOverrideAction = actions.length === 1
    && includesPhrase(normalized, ['tugas', 'jadikan', 'aksi', 'tindakan', 'untuk']);
  if (actions.length > 1) {
    warnings.push('Instruksi menyebut Like dan Follow sekaligus, jadi saran tindakan dari bentuk tautan dipertahankan.');
  }

  const items = parsedResults
    .filter((item) => item.valid && !item.isDuplicate)
    .map((item) => ({
      ...item,
      actionType: shouldOverrideAction ? actions[0] : item.actionType,
      estimatedReward: explicitReward ? explicitReward.amount : item.estimatedReward,
      rewardUnit: explicitReward?.unit || settings.rewardUnit,
      notes: 'Ditambahkan melalui instruksi Task Manager lokal.'
    }));

  if (!explicitReward && items.length > 0) {
    warnings.push('Reward tautan baru memakai nilai default dari Pengaturan. Nilai itu estimasi awal, bukan janji reward dari platform sumber tugas.');
  }
  return { items, parsedResults, warnings };
}

/**
 * Memahami instruksi bahasa Indonesia secara lokal dan berbasis aturan.
 * Hasilnya adalah rencana/usulan; fungsi ini tidak menjalankan perubahan data.
 */
export function analyzeIndonesianInstruction(instruction, {
  tasks = [],
  rewardEntries = null,
  settings = {}
} = {}) {
  const original = String(instruction || '').trim();
  const text = normalizeText(original);
  const platforms = detectPlatforms(text);
  const actions = detectActions(text);
  const statuses = detectStatuses(text);
  const strategy = detectStrategy(text, actions);
  const limit = detectLimit(text);
  const urls = extractInstructionUrls(original);

  const asksAutomation = includesPhrase(text, [
    'otomatis', 'auto like', 'auto follow', 'bot', 'like semua', 'follow semua',
    'selesaikan semua', 'kerjakan semua', 'klik semua'
  ]);
  const asksDeletion = includesPhrase(text, ['hapus', 'reset', 'bersihkan semua', 'kosongkan']);
  const asksAdd = urls.length > 0 && (
    includesPhrase(text, ['tambah', 'tambahkan', 'simpan', 'masukkan', 'buatkan', 'buat tugas', 'jadikan tugas'])
    || urls.length > 0
  );
  const asksSummary = includesPhrase(text, ['ringkas', 'ringkasan', 'statistik', 'hitung', 'berapa', 'total']);
  const asksQueue = includesPhrase(text, [
    'antrean', 'urutan', 'rekomendasi', 'dahulukan', 'kerjakan', 'kelompokkan',
    'berdasarkan platform', 'prioritas'
  ]);

  let intent = 'queue';
  if (asksAutomation) intent = 'automation_request';
  else if (asksDeletion) intent = 'destructive_request';
  else if (asksAdd) intent = 'add_tasks';
  else if (asksSummary && !asksQueue) intent = 'summary';
  else if (asksQueue) intent = 'queue';
  else if (asksSummary) intent = 'summary';

  const warnings = [];
  if (!original) warnings.push('Instruksi kosong. Tulis kebutuhan Anda atau pilih contoh instruksi.');
  if (asksAutomation) {
    warnings.push('Permintaan otomatisasi tidak dijalankan. Task Manager hanya menyusun antrean; Like dan Follow tetap wajib dilakukan manual.');
  }
  if (asksDeletion) {
    warnings.push('Penghapusan tidak dijalankan dari instruksi ini. Gunakan tombol hapus/reset yang sudah ada agar konfirmasi pentingnya jelas.');
  }

  const proposal = intent === 'add_tasks'
    ? buildProposedTasks(original, text, { tasks, settings, actions })
    : { items: [], parsedResults: [], warnings: [] };
  warnings.push(...proposal.warnings);

  const plan = buildTaskManagerPlan({
    tasks,
    rewardEntries,
    settings,
    filters: { platforms, actions, statuses },
    strategy,
    limit
  });

  const understood = [];
  if (platforms.length > 0) understood.push(`Platform: ${platforms.map((id) => PLATFORMS[id].name).join(', ')}`);
  if (actions.length > 0) understood.push(`Tindakan: ${actions.map((action) => action === 'like' ? 'Like' : 'Follow').join(', ')}`);
  if (statuses.length > 0) {
    const labels = { pending: 'Pending', in_progress: 'In Progress', completed: 'Completed' };
    understood.push(`Status: ${statuses.map((status) => labels[status]).join(', ')}`);
  }
  understood.push(`Strategi: ${plan.strategyLabel}`);
  if (limit) understood.push(`Batas antrean: ${limit} tugas`);
  if (urls.length > 0) understood.push(`${urls.length} tautan ditemukan`);

  const recognized = Boolean(original) && (
    asksAutomation || asksDeletion || asksAdd || asksSummary || asksQueue
    || platforms.length > 0 || actions.length > 0 || statuses.length > 0
    || strategy !== 'balanced' || limit !== null
  );
  if (original && !recognized) {
    warnings.push('Instruksi belum dikenali secara spesifik. Antrean seimbang ditampilkan; coba sebut platform, status, Like/Follow, atau strategi urutan.');
  }

  return {
    engine: TASK_MANAGER_ENGINE_INFO,
    instruction: original,
    intent,
    recognized,
    understood,
    warnings,
    requiresConfirmation: intent === 'add_tasks' && proposal.items.length > 0,
    proposedAction: intent === 'add_tasks'
      ? {
          type: 'add_tasks',
          items: proposal.items,
          parsedResults: proposal.parsedResults,
          confirmationMessage: 'Tugas hanya akan disimpan sebagai Pending setelah Anda mengonfirmasi. Like/Follow tetap dilakukan manual.'
        }
      : null,
    plan
  };
}

/**
 * Batas arsitektur mesin. Saat ini hanya mode lokal yang tersedia.
 */
export function createTaskManagerEngine({ mode = 'local' } = {}) {
  if (mode !== 'local') {
    throw new Error('Mesin AI eksternal belum terhubung. Gunakan mode lokal berbasis aturan.');
  }
  return Object.freeze({
    info: TASK_MANAGER_ENGINE_INFO,
    analyzeInstruction: analyzeIndonesianInstruction,
    buildPlan: buildTaskManagerPlan
  });
}

import test from 'node:test';
import assert from 'node:assert/strict';

const backingStore = new Map();
globalThis.localStorage = {
  getItem: (key) => backingStore.has(key) ? backingStore.get(key) : null,
  setItem: (key, value) => backingStore.set(key, String(value)),
  removeItem: (key) => backingStore.delete(key)
};

const taskManager = await import('../js/taskManager.js');
const storage = await import('../js/storage.js');
const ui = await import('../js/ui.js');

const settings = {
  rewardUnit: 'Poin',
  defaultLikeReward: 100,
  defaultFollowReward: 250,
  requireProof: true
};

function makeTask(patch = {}) {
  return {
    id: patch.id || 'task-1',
    platformId: 'youtube',
    actionType: 'like',
    contentType: 'video',
    rawUrl: 'https://www.youtube.com/watch?v=abc123',
    normalizedUrl: 'https://www.youtube.com/watch?v=abc123',
    targetIdentifier: 'video:abc123',
    title: 'Like Video YouTube',
    notes: '',
    status: 'pending',
    estimatedReward: 100,
    actualReward: null,
    rewardUnit: 'Poin',
    userConfirmedOpen: false,
    userConfirmedDone: false,
    proof: null,
    isSample: false,
    startedAt: null,
    completedAt: null,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    ...patch
  };
}

const tasks = [
  makeTask({ id: 'yt-like-old', title: 'YouTube Like lama', estimatedReward: 100, createdAt: '2026-12-18T00:00:00.000Z' }),
  makeTask({
    id: 'yt-follow',
    actionType: 'follow',
    contentType: 'channel',
    rawUrl: 'https://www.youtube.com/@contoh',
    normalizedUrl: 'https://www.youtube.com/@contoh',
    targetIdentifier: '@contoh',
    title: 'YouTube Follow',
    estimatedReward: 300,
    createdAt: '2026-12-19T00:00:00.000Z'
  }),
  makeTask({
    id: 'ig-progress',
    platformId: 'instagram',
    actionType: 'follow',
    contentType: 'profile',
    rawUrl: 'https://www.instagram.com/contoh/',
    normalizedUrl: 'https://www.instagram.com/contoh/',
    targetIdentifier: '@contoh',
    title: 'Instagram Follow berjalan',
    status: 'in_progress',
    estimatedReward: 5000,
    rewardUnit: 'Rp',
    userConfirmedOpen: true,
    startedAt: '2026-12-23T00:00:00.000Z',
    createdAt: '2026-12-22T00:00:00.000Z'
  }),
  makeTask({
    id: 'tt-like',
    platformId: 'tiktok',
    rawUrl: 'https://www.tiktok.com/@contoh/video/123',
    normalizedUrl: 'https://www.tiktok.com/@contoh/video/123',
    targetIdentifier: '@contoh',
    title: 'TikTok Like',
    estimatedReward: 7,
    rewardUnit: 'Coin',
    createdAt: '2026-12-21T00:00:00.000Z'
  }),
  makeTask({
    id: 'th-done',
    platformId: 'threads',
    actionType: 'follow',
    contentType: 'profile',
    rawUrl: 'https://www.threads.net/@contoh',
    normalizedUrl: 'https://www.threads.net/@contoh',
    targetIdentifier: '@contoh',
    title: 'Threads Follow selesai',
    status: 'completed',
    estimatedReward: 250,
    actualReward: 250,
    userConfirmedOpen: true,
    userConfirmedDone: true,
    proof: {
      id: 'proof-1',
      type: 'note',
      reference: 'Sudah Follow manual',
      mime: null,
      sizeKb: null,
      previewDataUrl: null,
      verifiedAt: '2026-12-23T01:00:00.000Z'
    },
    startedAt: '2026-12-23T00:30:00.000Z',
    completedAt: '2026-12-23T01:00:00.000Z',
    createdAt: '2026-12-17T00:00:00.000Z'
  })
];

const rewardEntries = [{
  id: 'reward-1',
  taskId: 'th-done',
  platformId: 'threads',
  actionType: 'follow',
  amount: 250,
  rewardUnit: 'Poin',
  recordedAt: '2026-12-23T01:00:00.000Z'
}];

test('mesin Tahap 2B jujur sebagai lokal berbasis aturan dan bukan AI eksternal', () => {
  assert.equal(taskManager.TASK_MANAGER_ENGINE_INFO.mode, 'local-rule-based');
  assert.equal(taskManager.TASK_MANAGER_ENGINE_INFO.realAiConnected, false);
  assert.equal(taskManager.TASK_MANAGER_ENGINE_INFO.requiresNetwork, false);
  assert.equal(taskManager.TASK_MANAGER_ENGINE_INFO.performsSocialActions, false);
  assert.throws(() => taskManager.createTaskManagerEngine({ mode: 'external-ai' }), /belum terhubung/);
});

test('instruksi Indonesia memahami platform, tindakan, status, strategi, dan batas antrean', () => {
  const analysis = taskManager.analyzeIndonesianInstruction(
    'Tampilkan 2 tugas YouTube dan Instagram yang belum selesai, Like dulu dan dahulukan reward terbesar.',
    { tasks, rewardEntries, settings }
  );

  assert.equal(analysis.intent, 'queue');
  assert.deepEqual(analysis.plan.filters.platforms, ['youtube', 'instagram']);
  assert.deepEqual(analysis.plan.filters.actions, ['like']);
  assert.deepEqual(analysis.plan.filters.statuses, ['pending', 'in_progress']);
  assert.equal(analysis.plan.strategy, 'reward_desc');
  assert.equal(analysis.plan.limit, 2);
  assert.equal(analysis.plan.queue.length, 1);
  assert.equal(analysis.plan.queue[0].task.id, 'yt-like-old');
  assert.match(analysis.understood.join(' '), /YouTube, Instagram/);
});

test('ringkasan dan pengelompokan memisahkan platform, tindakan, status, dan satuan reward', () => {
  const plan = taskManager.buildTaskManagerPlan({ tasks, rewardEntries, settings });

  assert.equal(plan.summary.total, 5);
  assert.equal(plan.summary.pending, 3);
  assert.equal(plan.summary.inProgress, 1);
  assert.equal(plan.summary.completed, 1);
  assert.equal(plan.summary.like, 2);
  assert.equal(plan.summary.follow, 3);
  assert.deepEqual(plan.summary.estimatedActiveByUnit, { Poin: 400, Rp: 5000, Coin: 7 });
  assert.deepEqual(plan.summary.earnedByUnit, { Poin: 250, Rp: 0, Coin: 0 });

  const youtube = plan.groups.byPlatform.find((group) => group.platformId === 'youtube');
  assert.equal(youtube.total, 2);
  assert.equal(youtube.like, 1);
  assert.equal(youtube.follow, 1);
  assert.equal(youtube.estimatedActiveByUnit.Poin, 400);

  const follow = plan.groups.byAction.find((group) => group.actionType === 'follow');
  assert.equal(follow.total, 3);
  assert.equal(follow.inProgress, 1);
  assert.equal(follow.completed, 1);
  assert.deepEqual(follow.estimatedActiveByUnit, { Poin: 300, Rp: 5000, Coin: 0 });
});

test('antrean seimbang mendahulukan In Progress lalu mengelompokkan platform', () => {
  const plan = taskManager.buildTaskManagerPlan({
    tasks,
    rewardEntries,
    settings,
    filters: { statuses: ['pending', 'in_progress'] },
    strategy: 'balanced'
  });

  assert.equal(plan.queue[0].task.id, 'ig-progress');
  assert.match(plan.queue[0].reasons.join(' '), /Sudah dimulai/);
  assert.deepEqual(
    plan.queue.slice(1, 3).map((item) => item.task.platformId),
    ['youtube', 'youtube']
  );
  assert.match(plan.recommendations.join(' '), /In Progress lebih dulu/);
  assert.match(plan.recommendations.join(' '), /secara manual/);
});

test('strategi reward tidak membandingkan Poin, Rp, dan Coin sebagai satuan yang sama', () => {
  const plan = taskManager.buildTaskManagerPlan({
    tasks,
    rewardEntries,
    settings,
    filters: { statuses: ['pending'] },
    strategy: 'reward_desc'
  });

  assert.deepEqual(
    plan.queue.map((item) => item.task.id),
    ['yt-follow', 'yt-like-old', 'tt-like']
  );
  assert.match(plan.recommendations.join(' '), /tidak dibandingkan/);
});

test('usulan penambahan dari instruksi meminta konfirmasi dan tidak mengubah data', () => {
  const before = structuredClone(tasks);
  const analysis = taskManager.analyzeIndonesianInstruction(
    'Tambahkan tugas follow https://www.instagram.com/akunbaru reward Rp5.000',
    { tasks, rewardEntries, settings }
  );

  assert.equal(analysis.intent, 'add_tasks');
  assert.equal(analysis.requiresConfirmation, true);
  assert.equal(analysis.proposedAction.items.length, 1);
  assert.equal(analysis.proposedAction.items[0].actionType, 'follow');
  assert.equal(analysis.proposedAction.items[0].estimatedReward, 5000);
  assert.equal(analysis.proposedAction.items[0].rewardUnit, 'Rp');
  assert.deepEqual(tasks, before);

  const ribu = taskManager.analyzeIndonesianInstruction(
    'Tambahkan tugas like https://youtu.be/baru123 reward 1,5 ribu poin',
    { tasks, rewardEntries, settings }
  );
  assert.equal(ribu.proposedAction.items[0].estimatedReward, 1500);
  assert.equal(ribu.proposedAction.items[0].rewardUnit, 'Poin');
});

test('usulan duplikat ekuivalen dan tautan tidak valid tidak siap disimpan', () => {
  const analysis = taskManager.analyzeIndonesianInstruction(
    'Tambahkan https://youtu.be/abc123 dan https://example.com/tugas',
    { tasks, rewardEntries, settings }
  );

  assert.equal(analysis.intent, 'add_tasks');
  assert.equal(analysis.proposedAction.items.length, 0);
  assert.equal(analysis.proposedAction.parsedResults.filter((item) => item.isDuplicate).length, 1);
  assert.equal(analysis.proposedAction.parsedResults.filter((item) => !item.valid).length, 1);
  assert.equal(analysis.requiresConfirmation, false);
});

test('permintaan bot, otomatisasi, dan penghapusan tidak dijalankan', () => {
  const automation = taskManager.analyzeIndonesianInstruction(
    'Like semua tugas secara otomatis dengan bot',
    { tasks, rewardEntries, settings }
  );
  assert.equal(automation.intent, 'automation_request');
  assert.equal(automation.proposedAction, null);
  assert.match(automation.warnings.join(' '), /tidak dijalankan/);
  assert.match(automation.warnings.join(' '), /manual/);

  const deletion = taskManager.analyzeIndonesianInstruction(
    'Hapus semua tugas yang sudah selesai',
    { tasks, rewardEntries, settings }
  );
  assert.equal(deletion.intent, 'destructive_request');
  assert.equal(deletion.proposedAction, null);
  assert.match(deletion.warnings.join(' '), /tidak dijalankan/);
});

test('instruksi kosong atau belum dikenali memberi peringatan dan antrean aman', () => {
  const empty = taskManager.analyzeIndonesianInstruction('', { tasks, rewardEntries, settings });
  assert.equal(empty.recognized, false);
  assert.match(empty.warnings.join(' '), /Instruksi kosong/);
  assert.ok(empty.plan.queue.length > 0);

  const unknown = taskManager.analyzeIndonesianInstruction(
    'Halo, apa kabar?',
    { tasks, rewardEntries, settings }
  );
  assert.equal(unknown.recognized, false);
  assert.match(unknown.warnings.join(' '), /belum dikenali/);
});

test('UI Task Manager menampilkan batasan lokal, kelompok, antrean, dan konfirmasi', () => {
  const analysis = taskManager.analyzeIndonesianInstruction(
    'Tambahkan tugas follow https://www.instagram.com/akunbaru reward 250 poin <script>alert(1)</script>',
    { tasks, rewardEntries, settings }
  );
  const html = ui.renderAssistantView({
    tasks,
    rewardEntries,
    settings,
    hasSample: false,
    assistantDraft: analysis.instruction,
    assistantAnalysis: analysis
  });

  assert.match(html, /Task Manager Lokal Berbasis Aturan/);
  assert.match(html, /Belum ada model AI atau API AI yang terhubung/);
  assert.match(html, /Kelompok Platform/);
  assert.match(html, /Kelompok Like &amp; Follow/);
  assert.match(html, /Antrean Tugas/);
  assert.match(html, /Tinjau &amp; Konfirmasi Penambahan/);
  assert.equal(html.includes('<script>alert(1)</script>'), false);
  assert.match(html, /&lt;script&gt;/);
});

test('Dashboard menyediakan akses Task Manager dan antrean rekomendasi', () => {
  const stats = {
    total: tasks.length,
    pending: 3,
    inProgress: 1,
    completed: 1,
    likeCount: 2,
    followCount: 3,
    completionRate: 20,
    earnedByUnit: { Poin: 250, Rp: 0, Coin: 0 },
    potentialByUnit: { Poin: 400, Rp: 5000, Coin: 7 },
    byPlatform: []
  };
  const html = ui.renderDashboardView({
    tasks,
    rewardEntries,
    stats,
    settings,
    hasSample: false
  });

  assert.match(html, /data-nav="assistant"/);
  assert.match(html, /AI Task Manager Lokal/);
  assert.match(html, /bukan model AI\/API eksternal/);
  assert.match(html, /Instagram Follow berjalan/);
});

test('setelah konfirmasi, usulan disimpan sebagai Pending melalui perlindungan Tahap 2A', () => {
  backingStore.clear();
  storage.initStorage();
  assert.equal(storage.resetAllData().ok, true);

  const analysis = taskManager.analyzeIndonesianInstruction(
    'Tambahkan tugas follow https://www.instagram.com/akunbaru reward Rp5.000',
    { tasks: storage.getTasks(), rewardEntries: [], settings: storage.getSettings() }
  );
  assert.equal(storage.getTasks().length, 0);
  assert.equal(analysis.requiresConfirmation, true);

  const result = storage.addTasks(analysis.proposedAction.items);
  assert.equal(result.ok, true);
  assert.equal(result.added.length, 1);
  assert.equal(result.added[0].status, 'pending');
  assert.equal(result.added[0].actionType, 'follow');
  assert.equal(result.added[0].estimatedReward, 5000);
  assert.equal(result.added[0].rewardUnit, 'Rp');
});

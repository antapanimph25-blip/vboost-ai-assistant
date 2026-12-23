import test from 'node:test';
import assert from 'node:assert/strict';

const backingStore = new Map();
let failMainWrites = false;

globalThis.localStorage = {
  getItem(key) {
    return backingStore.has(key) ? backingStore.get(key) : null;
  },
  setItem(key, value) {
    if (failMainWrites && key === 'vboost_assistant_v1') {
      throw new Error('QuotaExceededError (simulasi pengujian)');
    }
    backingStore.set(key, String(value));
  },
  removeItem(key) {
    backingStore.delete(key);
  }
};

const config = await import('../js/config.js');
const parser = await import('../js/linkParser.js');
const storage = await import('../js/storage.js');
const ui = await import('../js/ui.js');

const validJpegDataUrl = `data:image/jpeg;base64,${Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01, 0xff, 0xd9
]).toString('base64')}`;

function freshEmptyState() {
  backingStore.clear();
  failMainWrites = false;
  storage.initStorage();
  const reset = storage.resetAllData();
  assert.equal(reset.ok, true);
  assert.equal(storage.getTasks().length, 0);
}

function addParsedTask(url, patch = {}) {
  const parsed = parser.parseTaskUrl(url);
  assert.equal(parsed.valid, true, url);
  const result = storage.addTasks([{ ...parsed, ...patch }]);
  assert.equal(result.ok, true);
  assert.equal(result.added.length, 1);
  return result.added[0];
}

function startAndComplete(task, {
  proofType = 'note',
  proofReference = 'Sudah dilakukan manual di aplikasi resmi',
  proofMime = null,
  proofSizeKb = null,
  previewDataUrl = null,
  actualReward = task.estimatedReward
} = {}) {
  const started = storage.startTaskWithConfirmation(task.id, { confirmedManual: true });
  assert.equal(started.ok, true);
  const completed = storage.completeTaskWithProof(task.id, {
    confirmedManual: true,
    proofType,
    proofReference,
    proofMime,
    proofSizeKb,
    previewDataUrl,
    actualReward
  });
  assert.equal(completed.ok, true, completed.error);
  return completed.task;
}

function completedScreenshotPayload() {
  freshEmptyState();
  const task = addParsedTask('https://www.youtube.com/watch?v=backup123');
  startAndComplete(task, {
    proofType: 'screenshot',
    proofReference: 'bukti.jpg',
    proofMime: 'image/jpeg',
    proofSizeKb: 12.5,
    previewDataUrl: validJpegDataUrl,
    actualReward: 125
  });
  return JSON.parse(storage.exportBackupJson());
}

test('data URL screenshot hanya menerima gambar base64 dengan magic bytes valid', () => {
  assert.equal(config.isSafeImageDataUrl(validJpegDataUrl), true);
  assert.equal(config.isSafeImageDataUrl('x" onerror="alert(1)'), false);
  assert.equal(config.isSafeImageDataUrl('data:image/jpeg;base64,AAAA'), false);
  assert.equal(config.isSafeImageDataUrl('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='), false);
  assert.equal(config.isSafeImageDataUrl(`data:image/png;base64,${Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]).toString('base64')}`), true);
});

test('parser mengenali dan menormalisasi tautan utama empat platform', () => {
  const cases = [
    ['https://www.youtube.com/watch?v=abc&utm_source=x', 'youtube', 'video', 'like'],
    ['https://youtube.com/shorts/abc', 'youtube', 'shorts', 'like'],
    ['https://www.youtube.com/@contoh', 'youtube', 'channel', 'follow'],
    ['https://www.instagram.com/reel/ABC/?igsh=x', 'instagram', 'reel', 'like'],
    ['https://instagram.com/contoh/', 'instagram', 'profile', 'follow'],
    ['https://www.tiktok.com/@contoh/video/123', 'tiktok', 'video', 'like'],
    ['https://www.tiktok.com/@contoh', 'tiktok', 'profile', 'follow'],
    ['https://vt.tiktok.com/abc123/', 'tiktok', 'shortlink', 'like'],
    ['https://www.threads.net/@contoh/post/ABC', 'threads', 'thread', 'like'],
    ['https://threads.com/@contoh', 'threads', 'profile', 'follow']
  ];
  for (const [url, platformId, contentType, actionType] of cases) {
    const parsed = parser.parseTaskUrl(url);
    assert.equal(parsed.valid, true, url);
    assert.equal(parsed.platformId, platformId, url);
    assert.equal(parsed.contentType, contentType, url);
    assert.equal(parsed.actionType, actionType, url);
  }
  assert.equal(parser.parseTaskUrl('javascript:alert(1)').valid, false);
  assert.equal(parser.parseTaskUrl('https://example.com/post/1').valid, false);
});

test('duplikat tautan ekuivalen terdeteksi lintas bentuk URL', () => {
  const equivalentPairs = [
    ['https://youtu.be/abc123?si=x', 'https://www.youtube.com/watch?v=abc123&utm_source=y'],
    ['https://youtube.com/shorts/abc123', 'https://www.youtube.com/watch?v=abc123'],
    ['https://instagram.com/reel/ABC', 'https://www.instagram.com/reels/ABC/'],
    ['https://instagram.com/Contoh', 'https://www.instagram.com/contoh/'],
    ['https://threads.com/@Contoh', 'https://www.threads.net/@contoh/'],
    ['https://www.tiktok.com/@Contoh', 'https://tiktok.com/@contoh/']
  ];
  for (const [first, second] of equivalentPairs) {
    const parsed = parser.parseBulkTaskText(`${first}\n${second}`);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[1].isDuplicate, true, `${first} vs ${second}`);
  }

  freshEmptyState();
  addParsedTask('https://youtu.be/duplicate1');
  const duplicate = storage.addTasks([parser.parseTaskUrl('https://www.youtube.com/watch?v=duplicate1')]);
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.added.length, 0);
  assert.equal(duplicate.skipped.length, 1);
});

test('tugas hanya dapat diselesaikan melalui alur konfirmasi yang benar', () => {
  freshEmptyState();
  const task = addParsedTask('https://www.youtube.com/watch?v=workflow1');

  const directComplete = storage.completeTaskWithProof(task.id, {
    confirmedManual: true,
    proofType: 'note',
    proofReference: 'Sudah Like manual',
    actualReward: 100
  });
  assert.equal(directComplete.ok, false);
  assert.equal(storage.getTaskById(task.id).status, 'pending');

  assert.equal(storage.startTaskWithConfirmation(task.id).ok, false);
  assert.equal(storage.startTaskWithConfirmation(task.id, { confirmedManual: false }).ok, false);
  assert.equal(storage.startTaskWithConfirmation(task.id, { confirmedManual: true }).ok, true);

  assert.equal(storage.completeTaskWithProof(task.id, {
    confirmedManual: false,
    proofType: 'note',
    proofReference: 'Sudah Like manual',
    actualReward: 100
  }).ok, false);
  assert.equal(storage.completeTaskWithProof(task.id, {
    confirmedManual: true,
    proofType: 'note',
    proofReference: 'ok',
    actualReward: 100
  }).ok, false);
  assert.equal(storage.completeTaskWithProof(task.id, {
    confirmedManual: true,
    proofType: 'note',
    proofReference: 'Sudah Like manual di aplikasi resmi',
    actualReward: -1
  }).ok, false);

  const completed = storage.completeTaskWithProof(task.id, {
    confirmedManual: true,
    proofType: 'note',
    proofReference: 'Sudah Like manual di aplikasi resmi',
    actualReward: '125'
  });
  assert.equal(completed.ok, true);
  assert.equal(storage.getTaskById(task.id).status, 'completed');
  assert.equal(storage.computeStats().earnedByUnit.Poin, 125);
});

test('bukti screenshot wajib membawa gambar, MIME, dan ukuran yang valid', () => {
  freshEmptyState();
  const task = addParsedTask('https://www.instagram.com/reel/SCREENSHOT1/');
  assert.equal(storage.startTaskWithConfirmation(task.id, true).ok, true);

  const invalidAttempts = [
    { proofReference: 'bukti.jpg', proofMime: 'image/jpeg', proofSizeKb: 10, previewDataUrl: null },
    { proofReference: 'bukti.jpg', proofMime: 'image/jpeg', proofSizeKb: 10, previewDataUrl: 'x" onerror="alert(1)' },
    { proofReference: 'bukti.jpg', proofMime: 'text/html', proofSizeKb: 10, previewDataUrl: validJpegDataUrl },
    { proofReference: 'bukti.jpg', proofMime: 'image/jpeg', proofSizeKb: 0, previewDataUrl: validJpegDataUrl },
    { proofReference: '../bukti.jpg', proofMime: 'image/jpeg', proofSizeKb: 10, previewDataUrl: validJpegDataUrl }
  ];
  for (const attempt of invalidAttempts) {
    const result = storage.completeTaskWithProof(task.id, {
      confirmedManual: true,
      proofType: 'screenshot',
      actualReward: 100,
      ...attempt
    });
    assert.equal(result.ok, false);
    assert.equal(storage.getTaskById(task.id).status, 'in_progress');
  }

  const completed = storage.completeTaskWithProof(task.id, {
    confirmedManual: true,
    proofType: 'screenshot',
    proofReference: 'bukti.jpg',
    proofMime: 'image/jpeg',
    proofSizeKb: 12.5,
    previewDataUrl: validJpegDataUrl,
    actualReward: 100
  });
  assert.equal(completed.ok, true);
  assert.equal(storage.getTaskById(task.id).proof.previewDataUrl, validJpegDataUrl);
});

test('impor backup menolak XSS dan seluruh data yang tidak valid tanpa mengubah state lama', () => {
  const mutations = [
    ['XSS previewDataUrl', (p) => { p.data.tasks[0].proof.previewDataUrl = 'x" onerror="alert(1)'; }],
    ['status tidak valid', (p) => { p.data.tasks[0].status = 'bogus'; }],
    ['actionType tidak valid', (p) => { p.data.tasks[0].actionType = 'bogus'; }],
    ['platform tidak valid', (p) => { p.data.tasks[0].platformId = 'bogus'; }],
    ['contentType tidak valid', (p) => { p.data.tasks[0].contentType = 'bogus'; }],
    ['field asing pada tugas', (p) => { p.data.tasks[0].injected = '<script>alert(1)</script>'; }],
    ['pengaturan tidak valid', (p) => { p.data.settings.rewardUnit = 'USD'; }],
    ['reward tidak konsisten', (p) => { p.data.rewardEntries[0].amount = 999; }],
    ['reward hilang', (p) => { p.data.rewardEntries = []; }],
    ['reward ganda', (p) => { p.data.rewardEntries.push({ ...p.data.rewardEntries[0], id: 'reward-lain' }); }],
    ['riwayat merujuk tugas hilang', (p) => { p.data.history[0].taskId = 'tidak-ada'; }],
    ['event riwayat tidak valid', (p) => { p.data.history[0].eventType = 'bogus'; }],
    ['completed tanpa bukti', (p) => { p.data.tasks[0].proof = null; }],
    ['ID tugas duplikat', (p) => { p.data.tasks.push({ ...p.data.tasks[0] }); }],
    ['duplikat ekuivalen', (p) => {
      p.data.tasks.push({
        ...p.data.tasks[0],
        id: 'tugas-duplikat',
        status: 'pending',
        rawUrl: 'https://youtu.be/backup123',
        normalizedUrl: 'https://youtu.be/backup123',
        actualReward: null,
        userConfirmedOpen: false,
        userConfirmedDone: false,
        proof: null,
        startedAt: null,
        completedAt: null
      });
    }]
  ];

  for (const [name, mutate] of mutations) {
    const payload = completedScreenshotPayload();
    const beforeTitle = storage.getTasks()[0].title;
    mutate(payload);
    const result = storage.importBackupJson(JSON.stringify(payload));
    assert.equal(result.ok, false, name);
    assert.equal(storage.getTasks().length, 1, name);
    assert.equal(storage.getTasks()[0].title, beforeTitle, name);
    assert.equal(storage.getTasks()[0].status, 'completed', name);
  }
});

test('backup valid dapat diimpor dan preview berbahaya tidak dirender sebagai atribut', () => {
  const payload = completedScreenshotPayload();
  const exported = JSON.stringify(payload);
  freshEmptyState();
  const imported = storage.importBackupJson(exported);
  assert.equal(imported.ok, true, imported.error);
  assert.equal(storage.getTasks().length, 1);

  const maliciousTask = {
    ...storage.getTasks()[0],
    proof: {
      ...storage.getTasks()[0].proof,
      previewDataUrl: 'x" onerror="alert(1)'
    }
  };
  const html = ui.renderTaskCard(maliciousTask, 'Poin');
  assert.equal(html.includes('onerror='), false);
  assert.equal(html.includes('<img'), false);
});

test('kegagalan localStorage membatalkan mutasi dan mempertahankan data lama', () => {
  freshEmptyState();
  const task = addParsedTask('https://www.youtube.com/watch?v=storagefail1');
  const rawBefore = backingStore.get('vboost_assistant_v1');

  failMainWrites = true;
  const settingsResult = storage.updateSettings({ rewardUnit: 'Rp' });
  assert.equal(settingsResult.ok, false);
  assert.equal(storage.getSettings().rewardUnit, 'Poin');

  const startResult = storage.startTaskWithConfirmation(task.id, true);
  assert.equal(startResult.ok, false);
  assert.equal(storage.getTaskById(task.id).status, 'pending');

  const deleteResult = storage.deleteTask(task.id);
  assert.equal(deleteResult.ok, false);
  assert.equal(storage.getTasks().length, 1);
  assert.equal(backingStore.get('vboost_assistant_v1'), rawBefore);

  failMainWrites = false;
  assert.equal(storage.startTaskWithConfirmation(task.id, true).ok, true);
  assert.equal(storage.getTaskById(task.id).status, 'in_progress');
});

test('data lokal rusak disalin ke cadangan dan tidak langsung ditimpa', () => {
  backingStore.clear();
  failMainWrites = false;
  const corruptRaw = '{"tasks":[{"status":"bogus"}]}';
  backingStore.set('vboost_assistant_v1', corruptRaw);

  storage.initStorage();
  assert.equal(storage.getTasks().length, 0);
  assert.match(storage.getStorageWarning(), /tidak valid/);
  assert.equal(backingStore.get('vboost_assistant_v1'), corruptRaw);
  assert.equal(backingStore.get(storage.CORRUPT_BACKUP_KEY), corruptRaw);

  const task = addParsedTask('https://www.youtube.com/watch?v=aftercorrupt1');
  assert.ok(task.id);
  assert.notEqual(backingStore.get('vboost_assistant_v1'), corruptRaw);
  assert.equal(backingStore.get(storage.CORRUPT_BACKUP_KEY), corruptRaw);
});

test('statistik reward dipisahkan berdasarkan Poin, Rp, dan Coin', () => {
  freshEmptyState();
  const poinTask = addParsedTask('https://www.youtube.com/watch?v=poin123', { rewardUnit: 'Poin', estimatedReward: 100 });
  const rupiahTask = addParsedTask('https://www.instagram.com/reel/RUPIAH123/', { rewardUnit: 'Rp', estimatedReward: 5000 });
  const coinTask = addParsedTask('https://www.tiktok.com/@contoh/video/123456', { rewardUnit: 'Coin', estimatedReward: 7 });
  addParsedTask('https://www.threads.net/@contoh', { rewardUnit: 'Rp', estimatedReward: 2500 });

  startAndComplete(poinTask, { actualReward: 100 });
  startAndComplete(rupiahTask, { actualReward: 5000 });
  startAndComplete(coinTask, { actualReward: 7 });

  const stats = storage.computeStats();
  assert.deepEqual(stats.earnedByUnit, { Poin: 100, Rp: 5000, Coin: 7 });
  assert.deepEqual(stats.potentialByUnit, { Poin: 0, Rp: 2500, Coin: 0 });
  assert.equal(stats.byPlatform.find((p) => p.platformId === 'youtube').earnedByUnit.Poin, 100);
  assert.equal(stats.byPlatform.find((p) => p.platformId === 'instagram').earnedByUnit.Rp, 5000);
  assert.equal(stats.byPlatform.find((p) => p.platformId === 'tiktok').earnedByUnit.Coin, 7);

  const dashboard = ui.renderDashboardView({
    tasks: storage.getTasks(),
    stats,
    settings: storage.getSettings(),
    hasSample: false
  });
  assert.match(dashboard, /100 Poin/);
  assert.match(dashboard, /Rp 5\.000/);
  assert.match(dashboard, /7 Coin/);

  const statsHtml = ui.renderStatsView({ stats, settings: storage.getSettings() });
  assert.match(statsHtml, /Rp 5\.000/);
  assert.match(statsHtml, /7 Coin/);
});

test('perubahan tugas Completed memperbarui catatan reward secara konsisten', () => {
  freshEmptyState();
  const task = addParsedTask('https://www.youtube.com/watch?v=editdone1', {
    rewardUnit: 'Poin',
    estimatedReward: 100
  });
  startAndComplete(task, { actualReward: 100 });

  const edited = storage.updateTaskDetails(task.id, {
    title: 'Judul hasil edit',
    actionType: 'follow',
    estimatedReward: 200,
    actualReward: 7500,
    rewardUnit: 'Rp',
    notes: 'Dikoreksi'
  });
  assert.equal(edited.ok, true, edited.error);

  const updatedTask = storage.getTaskById(task.id);
  const entry = storage.getState().rewardEntries.find((r) => r.taskId === task.id);
  assert.equal(updatedTask.actionType, 'follow');
  assert.equal(updatedTask.actualReward, 7500);
  assert.equal(updatedTask.rewardUnit, 'Rp');
  assert.equal(entry.actionType, 'follow');
  assert.equal(entry.amount, 7500);
  assert.equal(entry.rewardUnit, 'Rp');
  assert.deepEqual(storage.computeStats().earnedByUnit, { Poin: 0, Rp: 7500, Coin: 0 });

  assert.equal(storage.updateTaskDetails(task.id, { actionType: 'bogus' }).ok, false);
  assert.equal(storage.getTaskById(task.id).actionType, 'follow');
});

test('fungsi lama tetap bekerja: sample, render, reopen, backup, reset, dan restore', () => {
  backingStore.clear();
  failMainWrites = false;
  storage.initStorage();
  assert.equal(storage.hasSampleData(), true);
  assert.ok(storage.getTasks().length >= 5);

  const state = storage.getState();
  const settings = storage.getSettings();
  const stats = storage.computeStats();
  const views = [
    ui.renderDashboardView({ tasks: state.tasks, stats, settings, hasSample: true }),
    ui.renderTasksView({
      tasks: state.tasks,
      filters: { platform: 'all', status: 'all', action: 'all', search: '', sort: 'newest' },
      settings,
      hasSample: true
    }),
    ui.renderAddView({ parserDraft: '', parsedResults: [], settings }),
    ui.renderHistoryView({ history: state.history, historyFilter: 'all', settings }),
    ui.renderStatsView({ stats, settings }),
    ui.renderSettingsView({ settings, hasSample: true })
  ];
  assert.ok(views.every((view) => typeof view === 'string' && view.length > 100));

  const completedSample = storage.getTasks().find((t) => t.status === 'completed');
  assert.equal(storage.reopenTask(completedSample.id).ok, true);
  assert.equal(storage.getTaskById(completedSample.id).status, 'in_progress');

  const backup = storage.exportBackupJson();
  assert.equal(storage.resetAllData().ok, true);
  assert.equal(storage.getTasks().length, 0);
  assert.equal(storage.importBackupJson(backup).ok, true);
  assert.ok(storage.getTasks().length >= 5);

  assert.equal(storage.clearSampleData().ok, true);
  assert.equal(storage.hasSampleData(), false);
  assert.equal(storage.restoreSampleData().ok, true);
  assert.equal(storage.hasSampleData(), true);
});

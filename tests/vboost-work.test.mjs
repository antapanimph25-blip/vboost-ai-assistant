import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const backingStore = new Map();
let failWorkWrites = false;

globalThis.localStorage = {
  getItem(key) {
    return backingStore.has(key) ? backingStore.get(key) : null;
  },
  setItem(key, value) {
    if (failWorkWrites && key === 'vboost_work_v1') {
      throw new Error('QuotaExceededError (simulasi pengujian)');
    }
    backingStore.set(key, String(value));
  },
  removeItem(key) {
    backingStore.delete(key);
  }
};

const work = await import('../js/vboostWork.js');
const ui = await import('../js/ui.js');

const validJpegDataUrl = `data:image/jpeg;base64,${Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01, 0xff, 0xd9
]).toString('base64')}`;

function freshWorkState() {
  backingStore.clear();
  failWorkWrites = false;
  work.initVBoostWorkStorage();
  assert.equal(work.getVBoostWorkSessions().length, 0);
}

function addSession(patch = {}) {
  const result = work.addVBoostWorkSession({
    platform: 'instagram',
    action: 'like',
    title: '@targetcontoh',
    targetUrl: 'https://www.instagram.com/p/contoh/',
    linkedAccount: '@akunsaya',
    instruction: 'Like postingan lalu kirim screenshot.',
    rewardUsd: 0.0057,
    slotsRemaining: 6,
    slotsTotal: 50,
    durationSeconds: null,
    proofRequired: true,
    proofType: 'screenshot',
    notes: '',
    ...patch
  });
  assert.equal(result.ok, true, result.error);
  return result.session;
}

function screenshotProof() {
  return {
    fileName: 'bukti.jpg',
    mime: 'image/jpeg',
    sizeKb: 12.5,
    dataUrl: validJpegDataUrl,
    addedAt: '2026-12-24T00:00:00.000Z'
  };
}

test('parser membaca kartu Instagram, TikTok, Telegram, YouTube, surfing, dan other', () => {
  const instagram = work.parseVBoostTaskText('Instagram Like @targetcontoh $0.0057 6/50 Start');
  assert.equal(instagram.draft.platform, 'instagram');
  assert.equal(instagram.draft.action, 'like');
  assert.equal(instagram.draft.rewardUsd, 0.0057);
  assert.equal(instagram.draft.slotsRemaining, 6);
  assert.equal(instagram.draft.slotsTotal, 50);
  assert.equal(instagram.draft.proofRequired, true);
  assert.equal(instagram.draft.proofType, 'screenshot');
  assert.equal(instagram.draft.sourceUrl, 'https://vboost.io/cabinet/social/ig');

  const tiktok = work.parseVBoostTaskText('TikTok Follow @kreator https://www.tiktok.com/@kreator $0.0109 3/20');
  assert.equal(tiktok.draft.platform, 'tiktok');
  assert.equal(tiktok.draft.action, 'follow');
  assert.equal(tiktok.draft.targetUrl, 'https://www.tiktok.com/@kreator');

  const telegram = work.parseVBoostTaskText('Telegram Join Channel Contoh $0.0069 10/100');
  assert.equal(telegram.draft.platform, 'telegram');
  assert.equal(telegram.draft.action, 'join');
  assert.match(telegram.warnings.join(' '), /jangan keluar terlalu cepat/i);

  const youtube = work.parseVBoostTaskText('YouTube Subscribers Channel Contoh $0.0100 15/50');
  assert.equal(youtube.draft.platform, 'youtube');
  assert.equal(youtube.draft.action, 'subscribe');

  const surfing = work.parseVBoostTaskText('Surfing example.com 20 seconds $0.0008 Visit Captcha on exit');
  assert.equal(surfing.draft.platform, 'surfing');
  assert.equal(surfing.draft.action, 'visit');
  assert.equal(surfing.draft.durationSeconds, 20);
  assert.equal(surfing.draft.proofRequired, false);
  assert.match(surfing.warnings.join(' '), /captcha/i);

  const other = work.parseVBoostTaskText('Other tasks Register + screenshot Review aplikasi contoh $0.0996 2/10');
  assert.equal(other.draft.platform, 'other');
  assert.equal(other.draft.proofRequired, true);
  assert.equal(other.draft.rewardUsd, 0.0996);
});

test('validasi menolak URL berbahaya, reward negatif, slot tidak masuk akal, dan screenshot palsu', () => {
  freshWorkState();
  const unsafeUrl = work.addVBoostWorkSession({
    platform: 'other',
    action: 'manual',
    title: 'Tugas contoh',
    targetUrl: 'javascript:alert(1)',
    rewardUsd: 0.01,
    proofRequired: false,
    proofType: 'none'
  });
  assert.equal(unsafeUrl.ok, false);

  const negativeReward = work.addVBoostWorkSession({
    platform: 'other',
    action: 'manual',
    title: 'Tugas contoh',
    rewardUsd: -0.01,
    proofRequired: false,
    proofType: 'none'
  });
  assert.equal(negativeReward.ok, false);

  const badSlots = work.addVBoostWorkSession({
    platform: 'other',
    action: 'manual',
    title: 'Tugas contoh',
    rewardUsd: 0.01,
    slotsRemaining: 11,
    slotsTotal: 10,
    proofRequired: false,
    proofType: 'none'
  });
  assert.equal(badSlots.ok, false);

  const session = addSession();
  const badProof = work.updateVBoostWorkSession(session.id, {
    proofScreenshot: {
      fileName: 'bukti.jpg',
      mime: 'image/jpeg',
      sizeKb: 10,
      dataUrl: 'x" onerror="alert(1)',
      addedAt: '2026-12-24T00:00:00.000Z'
    }
  });
  assert.equal(badProof.ok, false);
  assert.equal(work.getVBoostWorkSession(session.id).proofScreenshot, null);
});

test('reward USD enam desimal, ringkasan status, dan target payout dihitung dari catatan lokal', () => {
  freshWorkState();
  const queued = addSession({ title: 'Antre', rewardUsd: 0.001234 });
  const active = addSession({ title: 'Aktif', rewardUsd: 0.002345 });
  const paid = addSession({ title: 'Paid', rewardUsd: 0.0057 });

  assert.equal(work.formatUsd(0.001234), '$0.001234');
  assert.equal(work.transitionVBoostWorkSession(active.id, 'in_progress', { confirmedStarted: true }).ok, true);

  assert.equal(work.transitionVBoostWorkSession(paid.id, 'in_progress', { confirmedStarted: true }).ok, true);
  assert.equal(work.transitionVBoostWorkSession(paid.id, 'proof_ready', {
    confirmedManual: true,
    proofScreenshot: screenshotProof()
  }).ok, true);
  assert.equal(work.transitionVBoostWorkSession(paid.id, 'submitted', { confirmedSubmitted: true }).ok, true);
  assert.equal(work.transitionVBoostWorkSession(paid.id, 'paid', {}).ok, true);

  assert.equal(work.setVBoostPayoutTarget(0.0114).ok, true);
  const summary = work.summarizeVBoostWork();
  assert.equal(summary.counts.queued, 1);
  assert.equal(summary.counts.in_progress, 1);
  assert.equal(summary.counts.paid, 1);
  assert.equal(summary.queuedUsd, 0.001234);
  assert.equal(summary.activeUsd, 0.002345);
  assert.equal(summary.paidUsd, 0.0057);
  assert.equal(summary.payoutProgressPercent, 50);
  assert.equal(summary.payoutRemainingUsd, 0.0057);
  assert.equal(work.getVBoostWorkSession(queued.id).status, 'queued');
});

test('transisi status dijaga oleh konfirmasi manual dan syarat bukti', () => {
  freshWorkState();
  const session = addSession();

  assert.equal(work.transitionVBoostWorkSession(session.id, 'proof_ready', { confirmedManual: true }).ok, false);
  assert.equal(work.transitionVBoostWorkSession(session.id, 'in_progress', {}).ok, false);
  assert.equal(work.transitionVBoostWorkSession(session.id, 'in_progress', { confirmedStarted: true }).ok, true);

  const withoutProof = work.transitionVBoostWorkSession(session.id, 'proof_ready', {
    confirmedManual: true,
    proofNote: 'Sudah manual'
  });
  assert.equal(withoutProof.ok, false, 'Instagram screenshot wajib tidak boleh diganti catatan');
  assert.equal(work.getVBoostWorkSession(session.id).status, 'in_progress');

  assert.equal(work.transitionVBoostWorkSession(session.id, 'proof_ready', {
    confirmedManual: true,
    proofScreenshot: screenshotProof()
  }).ok, true);
  assert.equal(work.transitionVBoostWorkSession(session.id, 'submitted', {}).ok, false);
  assert.equal(work.transitionVBoostWorkSession(session.id, 'submitted', { confirmedSubmitted: true }).ok, true);
  assert.equal(work.transitionVBoostWorkSession(session.id, 'in_review', {}).ok, true);
  assert.equal(work.transitionVBoostWorkSession(session.id, 'rejected', {}).ok, false);
  assert.equal(work.transitionVBoostWorkSession(session.id, 'rejected', {
    rejectionReason: 'Screenshot tidak terbaca'
  }).ok, true);
  assert.equal(work.transitionVBoostWorkSession(session.id, 'appeal', {}).ok, false);
  assert.equal(work.transitionVBoostWorkSession(session.id, 'appeal', { confirmedAppeal: true }).ok, true);
  assert.equal(work.transitionVBoostWorkSession(session.id, 'paid', {}).ok, true);
  assert.equal(work.transitionVBoostWorkSession(session.id, 'queued', {}).ok, false);
  assert.equal(work.updateVBoostWorkSession(session.id, { title: 'Diubah' }).ok, false);
  assert.equal(work.updateVBoostWorkSession(session.id, { notes: 'Catatan pribadi' }).ok, true);
});

test('antrean mendahulukan bukti siap/in progress lalu reward dan slot antre', () => {
  freshWorkState();
  const lowReward = addSession({ title: 'Reward kecil', rewardUsd: 0.001, slotsRemaining: 1 });
  const highRewardManySlots = addSession({ title: 'Reward besar slot banyak', rewardUsd: 0.01, slotsRemaining: 20 });
  const highRewardFewSlots = addSession({ title: 'Reward besar slot sedikit', rewardUsd: 0.01, slotsRemaining: 2 });
  const active = addSession({ title: 'Sedang dikerjakan', rewardUsd: 0.0001 });
  assert.equal(work.transitionVBoostWorkSession(active.id, 'in_progress', { confirmedStarted: true }).ok, true);

  const sorted = work.sortVBoostWorkSessions(work.getVBoostWorkSessions());
  assert.deepEqual(
    sorted.map((session) => session.id),
    [active.id, highRewardFewSlots.id, highRewardManySlots.id, lowReward.id]
  );

  const filtered = work.filterVBoostWorkSessions(work.getVBoostWorkSessions(), {
    platform: 'instagram',
    status: 'queued',
    search: 'slot sedikit'
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, highRewardFewSlots.id);
});

test('data rusak dicadangkan, kegagalan simpan di-rollback, dan backup terpisah tervalidasi', () => {
  freshWorkState();
  const session = addSession();
  const exported = work.exportVBoostWorkJson();
  const parsedExport = JSON.parse(exported);
  assert.equal(parsedExport.app, 'vboost-work');
  assert.equal(parsedExport.state.sessions.length, 1);

  const malicious = JSON.parse(exported);
  malicious.state.sessions[0].title = '<img src=x onerror=alert(1)>';
  malicious.state.sessions[0].targetUrl = 'javascript:alert(1)';
  const rejectedImport = work.importVBoostWorkJson(JSON.stringify(malicious));
  assert.equal(rejectedImport.ok, false);
  assert.equal(work.getVBoostWorkSession(session.id).title, '@targetcontoh');

  const unknownField = JSON.parse(exported);
  unknownField.state.sessions[0].password = 'tidak-boleh';
  assert.equal(work.importVBoostWorkJson(JSON.stringify(unknownField)).ok, false);

  failWorkWrites = true;
  const failedAdd = work.addVBoostWorkSession({
    platform: 'other',
    action: 'manual',
    title: 'Tidak boleh tersimpan',
    rewardUsd: 0.01,
    proofRequired: false,
    proofType: 'none'
  });
  assert.equal(failedAdd.ok, false);
  assert.equal(work.getVBoostWorkSessions().length, 1);
  failWorkWrites = false;

  backingStore.set('vboost_work_v1', '{rusak');
  work.initVBoostWorkStorage();
  assert.equal(work.getVBoostWorkSessions().length, 0);
  assert.equal(backingStore.get('vboost_work_v1'), '{rusak');
  assert.equal(backingStore.get('vboost_work_v1_corrupt_backup'), '{rusak');
  assert.match(work.getVBoostWorkWarning(), /tidak valid/i);

  const restored = work.importVBoostWorkJson(exported);
  assert.equal(restored.ok, true);
  assert.equal(restored.count, 1);
  assert.equal(backingStore.get('vboost_work_v1_corrupt_backup'), '{rusak');
});

test('UI Mode Kerja menampilkan batas manual, checklist, timer surfing, dan escape XSS', async () => {
  freshWorkState();
  const session = addSession({
    platform: 'surfing',
    action: 'visit',
    title: '<script>alert(1)</script>',
    targetUrl: 'https://example.com/',
    instruction: '<img src=x onerror=alert(1)>',
    rewardUsd: 0.0008,
    durationSeconds: 20,
    proofRequired: false,
    proofType: 'none'
  });
  const html = ui.renderVBoostWorkView({
    workState: work.getVBoostWorkState(),
    filters: { platform: 'all', status: 'all', search: '' },
    pasteDraft: '',
    draft: work.parseVBoostTaskText('Instagram Like @contoh $0.0057 6/50').draft,
    draftWarnings: [],
    selectedId: session.id,
    proofDraft: null,
    timer: { sessionId: session.id, remaining: 20 }
  });

  assert.match(html, /Kerja VBoost/);
  assert.match(html, /Tidak terhubung langsung ke akun VBoost/);
  assert.match(html, /tidak menekan Start\/Visit/);
  assert.match(html, /Tekan Visit sendiri di cabinet VBoost/);
  assert.match(html, /selesaikan captcha keluar sendiri/);
  assert.match(html, /Timer surfing manual/);
  assert.match(html, /Bukti sudah dikirim|Saya sudah Visit/);
  assert.match(html, /Target payout pribadi/);
  assert.match(html, /Backup Mode Kerja/);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.doesNotMatch(html, /<img src=x onerror=alert\(1\)>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);

  const checklist = work.buildVBoostChecklist(session);
  assert.equal(checklist.length, 5);
  assert.match(checklist.map((step) => step.label).join(' '), /Kirim bukti sendiri/);

  const indexHtml = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(indexHtml, /data-nav="vboost-work"/);
  assert.match(indexHtml, /Kerja VBoost/);
});

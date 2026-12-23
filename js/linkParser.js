/**
 * VBOOST AI ASSISTANT — Pembaca & Pengelompok Tautan Tugas
 *
 * Fitur:
 * - Mengekstrak satu atau banyak URL dari teks tempelan (mis. dari WhatsApp/Telegram)
 * - Mendeteksi platform resmi: YouTube, Instagram, TikTok, Threads
 * - Mendeteksi jenis konten (video, shorts, channel, reel, post, profile, thread)
 * - Memberikan saran tindakan (Like / Follow) yang dapat diedit pengguna
 * - Membersihkan parameter pelacak (utm_*, si, igsh, fbclid, dll.)
 * - Menolak protokol berbahaya (javascript:, data:, dll.)
 * - Mendeteksi duplikat terhadap daftar tugas tersimpan
 */

import { PLATFORMS, CONTENT_LABELS, isSafeHttpUrl } from './config.js';

const TRACKING_PARAMS = new Set([
  'si',
  'igshid',
  'igsh',
  'fbclid',
  'gclid',
  'feature',
  'sender_device',
  'sender_web_id',
  'is_from_webapp',
  'is_copy_url',
  'xmt',
  'slof'
]);

const URL_EXTRACT_REGEX = /https?:\/\/[^\s<>"')\]}]+/gi;

/**
 * Mengambil semua URL dari teks bebas atau satu tautan polos.
 */
export function extractUrlsFromText(rawText) {
  const input = String(rawText || '').trim();
  if (!input) return [];

  const matches = input.match(URL_EXTRACT_REGEX);
  if (matches && matches.length > 0) {
    return matches.map((m) => m.replace(/[.,;!?]+$/, ''));
  }

  // Fallback jika pengguna menempelkan tautan tanpa "https://"
  return input
    .split(/[\n,;]+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      if (/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(line) || /^(www\.)?(youtube\.com|youtu\.be|instagram\.com|tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com|threads\.net|threads\.com)/i.test(line)) {
        return 'https://' + line;
      }
      return line;
    });
}

/**
 * Membersihkan query parameter pelacak sembari mempertahankan parameter penting (mis. ?v= di YouTube).
 */
function cleanTrackingParams(urlObj, platformId) {
  const clean = new URL(urlObj.toString());
  const keys = Array.from(clean.searchParams.keys());

  for (const key of keys) {
    const lower = key.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_PARAMS.has(lower)) {
      clean.searchParams.delete(key);
    }
  }

  if (platformId === 'youtube' && clean.hostname.includes('youtube.com') && clean.pathname === '/watch') {
    const videoId = clean.searchParams.get('v');
    clean.search = videoId ? `?v=${encodeURIComponent(videoId)}` : '';
  }

  if (platformId === 'instagram' || platformId === 'threads' || platformId === 'tiktok') {
    clean.search = '';
  }

  clean.hash = '';
  return clean.toString();
}

/**
 * Menganalisis satu URL menjadi objek tugas terstruktur.
 */
export function parseTaskUrl(rawInput, { existingTasks = [], defaultLikeReward = 100, defaultFollowReward = 250 } = {}) {
  const rawUrl = String(rawInput || '').trim();

  if (!isSafeHttpUrl(rawUrl)) {
    return {
      valid: false,
      rawUrl,
      error: 'Format tautan tidak valid atau tidak menggunakan protokol aman (https://).'
    };
  }

  let urlObj;
  try {
    urlObj = new URL(rawUrl);
  } catch {
    return {
      valid: false,
      rawUrl,
      error: 'Tautan tidak dapat dibaca.'
    };
  }

  const host = urlObj.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  const path = urlObj.pathname;
  const segments = path.split('/').filter(Boolean);

  let platformId = null;
  let contentType = 'post';
  let suggestedAction = 'like';
  let targetIdentifier = host;
  let title = '';

  // 1. YouTube
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'music.youtube.com') {
    platformId = 'youtube';
    if (host === 'youtu.be' && segments[0]) {
      contentType = 'video';
      suggestedAction = 'like';
      targetIdentifier = `video:${segments[0]}`;
      title = `Like Video YouTube (${segments[0]})`;
    } else if (path === '/watch' && urlObj.searchParams.get('v')) {
      const vid = urlObj.searchParams.get('v');
      contentType = 'video';
      suggestedAction = 'like';
      targetIdentifier = `video:${vid}`;
      title = `Like Video YouTube (${vid})`;
    } else if (segments[0] === 'shorts' && segments[1]) {
      contentType = 'shorts';
      suggestedAction = 'like';
      targetIdentifier = `shorts:${segments[1]}`;
      title = `Like YouTube Shorts (${segments[1]})`;
    } else if (segments[0] && segments[0].startsWith('@')) {
      contentType = 'channel';
      suggestedAction = 'follow';
      targetIdentifier = segments[0];
      title = `Follow / Subscribe ${segments[0]}`;
    } else if (['channel', 'c', 'user'].includes(segments[0]) && segments[1]) {
      contentType = 'channel';
      suggestedAction = 'follow';
      targetIdentifier = segments[1];
      title = `Follow / Subscribe Channel ${segments[1]}`;
    } else {
      contentType = 'video';
      suggestedAction = 'like';
      targetIdentifier = path.slice(1) || 'youtube.com';
      title = 'Tugas YouTube';
    }
  }
  // 2. Instagram
  else if (host === 'instagram.com') {
    platformId = 'instagram';
    if ((segments[0] === 'p' || segments[0] === 'tv') && segments[1]) {
      contentType = 'post';
      suggestedAction = 'like';
      targetIdentifier = `post:${segments[1]}`;
      title = `Like Postingan Instagram (${segments[1]})`;
    } else if ((segments[0] === 'reel' || segments[0] === 'reels') && segments[1]) {
      contentType = 'reel';
      suggestedAction = 'like';
      targetIdentifier = `reel:${segments[1]}`;
      title = `Like Reels Instagram (${segments[1]})`;
    } else if (segments[0] && !['explore', 'accounts', 'direct', 'stories'].includes(segments[0])) {
      contentType = 'profile';
      suggestedAction = 'follow';
      targetIdentifier = `@${segments[0].replace(/^@/, '')}`;
      title = `Follow Instagram ${targetIdentifier}`;
    } else {
      contentType = 'post';
      suggestedAction = 'like';
      targetIdentifier = path.slice(1) || 'instagram.com';
      title = 'Tugas Instagram';
    }
  }
  // 3. TikTok
  else if (host === 'tiktok.com' || host === 'vt.tiktok.com' || host === 'vm.tiktok.com') {
    platformId = 'tiktok';
    if (host === 'vt.tiktok.com' || host === 'vm.tiktok.com') {
      contentType = 'shortlink';
      suggestedAction = 'like';
      targetIdentifier = segments[0] || host;
      title = `Like Konten TikTok (${targetIdentifier})`;
    } else if (segments[0] && segments[0].startsWith('@') && (segments[1] === 'video' || segments[1] === 'photo')) {
      contentType = 'video';
      suggestedAction = 'like';
      targetIdentifier = segments[0];
      title = `Like ${segments[1] === 'photo' ? 'Foto' : 'Video'} TikTok ${segments[0]}`;
    } else if (segments[0] && segments[0].startsWith('@')) {
      contentType = 'profile';
      suggestedAction = 'follow';
      targetIdentifier = segments[0];
      title = `Follow Akun TikTok ${segments[0]}`;
    } else {
      contentType = 'video';
      suggestedAction = 'like';
      targetIdentifier = segments[0] || 'tiktok.com';
      title = 'Tugas TikTok';
    }
  }
  // 4. Threads
  else if (host === 'threads.net' || host === 'threads.com') {
    platformId = 'threads';
    if (segments[0] && segments[0].startsWith('@') && segments[1] === 'post' && segments[2]) {
      contentType = 'thread';
      suggestedAction = 'like';
      targetIdentifier = segments[0];
      title = `Like Thread ${segments[0]}`;
    } else if (segments[0] && segments[0].startsWith('@')) {
      contentType = 'profile';
      suggestedAction = 'follow';
      targetIdentifier = segments[0];
      title = `Follow Threads ${segments[0]}`;
    } else {
      contentType = 'thread';
      suggestedAction = 'like';
      targetIdentifier = segments[0] || 'threads.net';
      title = 'Tugas Threads';
    }
  } else {
    return {
      valid: false,
      rawUrl,
      error: `Platform "${host}" belum didukung. Gunakan tautan resmi YouTube, Instagram, TikTok, atau Threads.`
    };
  }

  const normalizedUrl = cleanTrackingParams(urlObj, platformId);
  const existingDuplicate = existingTasks.find(
    (t) => t.normalizedUrl.toLowerCase() === normalizedUrl.toLowerCase() && t.actionType === suggestedAction
  );

  const estimatedReward = suggestedAction === 'follow'
    ? Number(defaultFollowReward) || 0
    : Number(defaultLikeReward) || 0;

  return {
    valid: true,
    rawUrl,
    normalizedUrl,
    platformId,
    platformName: PLATFORMS[platformId].name,
    contentType,
    contentLabel: CONTENT_LABELS[contentType] || contentType,
    actionType: suggestedAction,
    targetIdentifier,
    title,
    estimatedReward,
    isDuplicate: Boolean(existingDuplicate),
    duplicateTaskId: existingDuplicate?.id || null
  };
}

/**
 * Memproses input teks massal menjadi array hasil analisis yang sudah dikelompokkan & dicek duplikatnya.
 */
export function parseBulkTaskText(rawText, options = {}) {
  const urls = extractUrlsFromText(rawText);
  const seenInBatch = new Set();
  const results = [];

  for (const url of urls) {
    const parsed = parseTaskUrl(url, options);
    if (parsed.valid) {
      const batchKey = `${parsed.normalizedUrl.toLowerCase()}::${parsed.actionType}`;
      if (seenInBatch.has(batchKey)) {
        parsed.isDuplicate = true;
        parsed.duplicateReason = 'Duplikat dalam teks yang sama';
      } else {
        seenInBatch.add(batchKey);
      }
    }
    results.push(parsed);
  }

  return results;
}

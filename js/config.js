/**
 * VBOOST AI ASSISTANT — Konfigurasi Aplikasi & Helper Umum
 * Tidak menyimpan kredensial, password, OTP, atau token akun media sosial.
 */

export const APP_VERSION = '1.0.0';
export const STORAGE_KEY = 'vboost_assistant_v1';

export const PLATFORMS = {
  youtube: {
    id: 'youtube',
    name: 'YouTube',
    domain: 'youtube.com',
    color: '#DC2626',
    softBg: '#FEE2E2',
    iconClass: 'pf-youtube',
    officialApiNote: 'Mendukung referensi publik YouTube Data API v3 (opsional tahap lanjutan, read-only).'
  },
  instagram: {
    id: 'instagram',
    name: 'Instagram',
    domain: 'instagram.com',
    color: '#DB2777',
    softBg: '#FCE7F3',
    iconClass: 'pf-instagram',
    officialApiNote: 'Gunakan aplikasi/situs resmi Instagram untuk tindakan Like/Follow manual.'
  },
  tiktok: {
    id: 'tiktok',
    name: 'TikTok',
    domain: 'tiktok.com',
    color: '#0F172A',
    softBg: '#E2E8F0',
    iconClass: 'pf-tiktok',
    officialApiNote: 'Tautan pendek vt.tiktok.com tetap dikenali dan dibuka lewat halaman resmi.'
  },
  threads: {
    id: 'threads',
    name: 'Threads',
    domain: 'threads.net',
    color: '#27272A',
    softBg: '#E4E4E7',
    iconClass: 'pf-threads',
    officialApiNote: 'Mendukung tautan resmi threads.net dan threads.com.'
  }
};

export const PLATFORM_LIST = Object.values(PLATFORMS);

export const STATUS_META = {
  pending: {
    id: 'pending',
    label: 'Pending',
    labelId: 'Menunggu',
    color: '#D97706',
    badgeClass: 'badge-pending'
  },
  in_progress: {
    id: 'in_progress',
    label: 'In Progress',
    labelId: 'Dikerjakan',
    color: '#2563EB',
    badgeClass: 'badge-in_progress'
  },
  completed: {
    id: 'completed',
    label: 'Completed',
    labelId: 'Selesai',
    color: '#059669',
    badgeClass: 'badge-completed'
  }
};

export const ACTION_META = {
  like: {
    id: 'like',
    label: 'Like',
    badgeClass: 'badge-action-like'
  },
  follow: {
    id: 'follow',
    label: 'Follow',
    badgeClass: 'badge-action-follow'
  }
};

export const CONTENT_LABELS = {
  video: 'Video',
  shorts: 'Shorts',
  channel: 'Channel',
  reel: 'Reels',
  post: 'Postingan',
  profile: 'Profil',
  thread: 'Thread',
  shortlink: 'Tautan Pendek'
};

export const REWARD_UNITS = ['Poin', 'Rp', 'Coin'];
export const VALID_STATUSES = ['pending', 'in_progress', 'completed'];
export const VALID_ACTIONS = ['like', 'follow'];
export const VALID_CONTENT_TYPES = Object.keys(CONTENT_LABELS);
export const VALID_PROOF_TYPES = ['note', 'url', 'screenshot'];
export const VALID_HISTORY_EVENTS = ['created', 'started', 'completed', 'reopened', 'edited', 'deleted', 'backup_imported'];
export const MAX_PROOF_DATA_URL_LENGTH = 1500000;

/**
 * Ikon SVG sederhana & tajam (tanpa ketergantungan library eksternal)
 */
export const ICONS = {
  home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9 21v-6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v6"/></svg>`,
  tasks: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="m8 11 2 2 4-4"/><path d="M16 11h1M8 16h8"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>`,
  history: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>`,
  stats: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  external: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M10 14 20 4"/><path d="M20 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg>`,
  checkCircle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
  link: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l2.5-2.5a5 5 0 0 0-7-7l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.5-.5L4 13a5 5 0 0 0 7 7l1.5-1.5"/></svg>`,
  download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>`,
  upload: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 21h14"/></svg>`,
  info: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  award: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="5"/><path d="M8.5 13 7 21l5-3 5 3-1.5-8"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  image: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5L5 20"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>`,
  youtube: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M22.5 7.2a2.8 2.8 0 0 0-2-2C18.8 4.7 12 4.7 12 4.7s-6.8 0-8.5.5a2.8 2.8 0 0 0-2 2A29 29 0 0 0 1 12a29 29 0 0 0 .5 4.8 2.8 2.8 0 0 0 2 2c1.7.5 8.5.5 8.5.5s6.8 0 8.5-.5a2.8 2.8 0 0 0 2-2A29 29 0 0 0 23 12a29 29 0 0 0-.5-4.8zM9.8 15.2V8.8L15.6 12l-5.8 3.2z"/></svg>`,
  instagram: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none"/></svg>`,
  tiktok: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5 2.59 2.59 0 1 1 .8-5.05V9.68a5.65 5.65 0 0 0-.8-.06A5.68 5.68 0 1 0 15.54 15V8.69a7.34 7.34 0 0 0 4.3 1.38V6.98a4.28 4.28 0 0 1-3.24-1.16z"/></svg>`,
  threads: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 11.4c-.3-2.6-2-4-4.5-4-2.1 0-3.7 1.1-4.2 2.8"/><path d="M19.5 12c0 4.6-3.1 8-7.5 8-4.7 0-8-3.4-8-8s3.3-8 8-8c3.6 0 6.3 1.9 7.2 4.9"/><path d="M16.2 12c0 2.7-1.4 4.2-3.7 4.2-1.6 0-2.8-.9-2.8-2.2 0-1.5 1.3-2.4 3.4-2.4 1.2 0 2.2.2 3.1.6.7 1.6 1.5 2.6 2.8 2.4"/></svg>`
};

/**
 * Escapes HTML untuk mencegah XSS saat merender input pengguna.
 */
export function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Validasi aman agar tautan hanya menggunakan protokol http/https.
 */
export function isSafeHttpUrl(url) {
  try {
    const parsed = new URL(String(url).trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Memvalidasi data URL gambar bukti secara ketat.
 * Hanya JPEG/PNG/WebP base64 dengan magic bytes yang sesuai yang diterima,
 * sehingga string hasil impor tidak dapat menyuntikkan atribut HTML.
 */
export function isSafeImageDataUrl(value) {
  if (typeof value !== 'string' || value.length > MAX_PROOF_DATA_URL_LENGTH) return false;
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 !== 0) return false;

  let binary;
  try {
    binary = atob(match[2]);
  } catch {
    return false;
  }
  if (binary.length < 12) return false;

  const bytes = Array.from(binary.slice(0, 12), (ch) => ch.charCodeAt(0));
  if (match[1] === 'jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (match[1] === 'png') {
    return bytes.slice(0, 8).join(',') === '137,80,78,71,13,10,26,10';
  }
  return binary.slice(0, 4) === 'RIFF' && binary.slice(8, 12) === 'WEBP';
}

/**
 * Membuat UUID sederhana untuk browser modern & fallback Android WebView lama.
 */
export function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'vb-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

/**
 * Format angka reward sesuai satuan aktif (Rp / Poin / Coin).
 */
export function formatReward(amount, unit = 'Poin') {
  const num = Number(amount) || 0;
  const formatted = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: num % 1 === 0 ? 0 : 2
  }).format(num);
  if (unit === 'Rp') return `Rp ${formatted}`;
  return `${formatted} ${unit}`;
}

/**
 * Format tanggal & jam dalam Bahasa Indonesia ringkas.
 */
export function formatDateTime(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

/**
 * Format tanggal pendek (untuk label grafik / kartu).
 */
export function formatShortDate(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short'
  }).format(date);
}

/**
 * Format waktu relatif ("Baru saja", "5 mnt lalu", dst.).
 */
export function formatRelativeTime(iso) {
  if (!iso) return '';
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return formatShortDate(iso);
}

/**
 * Data contoh awal (aman, jelas bertanda isSample = true) agar pemula
 * langsung melihat bagaimana dashboard, statistik, dan bukti bekerja.
 */
export function buildSampleSeed() {
  const now = Date.now();
  const hoursAgo = (h) => new Date(now - h * 3600 * 1000).toISOString();

  const tasks = [
    {
      id: 'sample-yt-1',
      platformId: 'youtube',
      actionType: 'like',
      contentType: 'video',
      rawUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      normalizedUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      targetIdentifier: 'video:dQw4w9WgXcQ',
      title: 'Like Video YouTube Edukasi Kreator (Contoh)',
      notes: 'Tonton minimal sebentar sebelum menekan Like secara manual.',
      status: 'completed',
      estimatedReward: 150,
      actualReward: 150,
      rewardUnit: 'Poin',
      userConfirmedOpen: true,
      userConfirmedDone: true,
      proof: {
        id: 'proof-sample-yt-1',
        type: 'note',
        reference: 'Contoh bukti: Like manual sudah dikonfirmasi di aplikasi YouTube.',
        mime: null,
        sizeKb: null,
        verifiedAt: hoursAgo(26)
      },
      isSample: true,
      startedAt: hoursAgo(26.5),
      completedAt: hoursAgo(26),
      createdAt: hoursAgo(28),
      updatedAt: hoursAgo(26)
    },
    {
      id: 'sample-ig-1',
      platformId: 'instagram',
      actionType: 'follow',
      contentType: 'profile',
      rawUrl: 'https://www.instagram.com/instagram/',
      normalizedUrl: 'https://www.instagram.com/instagram/',
      targetIdentifier: '@instagram',
      title: 'Follow Akun Instagram @instagram (Contoh)',
      notes: 'Pastikan menekan tombol Follow manual di aplikasi Instagram.',
      status: 'completed',
      estimatedReward: 250,
      actualReward: 250,
      rewardUnit: 'Poin',
      userConfirmedOpen: true,
      userConfirmedDone: true,
      proof: {
        id: 'proof-sample-ig-1',
        type: 'note',
        reference: 'Contoh bukti: Status Following terlihat aktif pada profil tujuan.',
        mime: null,
        sizeKb: null,
        verifiedAt: hoursAgo(8)
      },
      isSample: true,
      startedAt: hoursAgo(8.4),
      completedAt: hoursAgo(8),
      createdAt: hoursAgo(12),
      updatedAt: hoursAgo(8)
    },
    {
      id: 'sample-tt-1',
      platformId: 'tiktok',
      actionType: 'like',
      contentType: 'video',
      rawUrl: 'https://www.tiktok.com/@tiktok/video/7106594312292453675',
      normalizedUrl: 'https://www.tiktok.com/@tiktok/video/7106594312292453675',
      targetIdentifier: '@tiktok',
      title: 'Like Video TikTok @tiktok (Contoh)',
      notes: 'Tugas sedang dikerjakan — lanjutkan verifikasi setelah Like manual.',
      status: 'in_progress',
      estimatedReward: 120,
      actualReward: null,
      rewardUnit: 'Poin',
      userConfirmedOpen: true,
      userConfirmedDone: false,
      proof: null,
      isSample: true,
      startedAt: hoursAgo(2),
      completedAt: null,
      createdAt: hoursAgo(5),
      updatedAt: hoursAgo(2)
    },
    {
      id: 'sample-th-1',
      platformId: 'threads',
      actionType: 'follow',
      contentType: 'profile',
      rawUrl: 'https://www.threads.net/@threads',
      normalizedUrl: 'https://www.threads.net/@threads',
      targetIdentifier: '@threads',
      title: 'Follow Profil Threads @threads (Contoh)',
      notes: 'Siap dibuka secara manual melalui aplikasi Threads atau browser.',
      status: 'pending',
      estimatedReward: 250,
      actualReward: null,
      rewardUnit: 'Poin',
      userConfirmedOpen: false,
      userConfirmedDone: false,
      proof: null,
      isSample: true,
      startedAt: null,
      completedAt: null,
      createdAt: hoursAgo(3),
      updatedAt: hoursAgo(3)
    },
    {
      id: 'sample-yt-2',
      platformId: 'youtube',
      actionType: 'follow',
      contentType: 'channel',
      rawUrl: 'https://www.youtube.com/@YouTube',
      normalizedUrl: 'https://www.youtube.com/@YouTube',
      targetIdentifier: '@YouTube',
      title: 'Follow / Subscribe Channel @YouTube (Contoh)',
      notes: 'Gunakan konfirmasi manual sebelum membuka halaman channel.',
      status: 'pending',
      estimatedReward: 300,
      actualReward: null,
      rewardUnit: 'Poin',
      userConfirmedOpen: false,
      userConfirmedDone: false,
      proof: null,
      isSample: true,
      startedAt: null,
      completedAt: null,
      createdAt: hoursAgo(1.5),
      updatedAt: hoursAgo(1.5)
    }
  ];

  const rewardEntries = [
    {
      id: 'rw-sample-1',
      taskId: 'sample-yt-1',
      platformId: 'youtube',
      actionType: 'like',
      amount: 150,
      rewardUnit: 'Poin',
      recordedAt: hoursAgo(26)
    },
    {
      id: 'rw-sample-2',
      taskId: 'sample-ig-1',
      platformId: 'instagram',
      actionType: 'follow',
      amount: 250,
      rewardUnit: 'Poin',
      recordedAt: hoursAgo(8)
    }
  ];

  const history = [
    {
      id: 'hist-sample-4',
      taskId: 'sample-ig-1',
      taskTitle: 'Follow Akun Instagram @instagram (Contoh)',
      platformId: 'instagram',
      eventType: 'completed',
      fromStatus: 'in_progress',
      toStatus: 'completed',
      rewardDelta: 250,
      summary: 'Terverifikasi manual dengan bukti catatan. Reward +250 Poin tercatat.',
      occurredAt: hoursAgo(8)
    },
    {
      id: 'hist-sample-3',
      taskId: 'sample-tt-1',
      taskTitle: 'Like Video TikTok @tiktok (Contoh)',
      platformId: 'tiktok',
      eventType: 'started',
      fromStatus: 'pending',
      toStatus: 'in_progress',
      rewardDelta: null,
      summary: 'Pengguna mengonfirmasi pembukaan tautan resmi TikTok untuk dikerjakan manual.',
      occurredAt: hoursAgo(2)
    },
    {
      id: 'hist-sample-2',
      taskId: 'sample-yt-1',
      taskTitle: 'Like Video YouTube Edukasi Kreator (Contoh)',
      platformId: 'youtube',
      eventType: 'completed',
      fromStatus: 'in_progress',
      toStatus: 'completed',
      rewardDelta: 150,
      summary: 'Terverifikasi manual dengan bukti catatan. Reward +150 Poin tercatat.',
      occurredAt: hoursAgo(26)
    },
    {
      id: 'hist-sample-1',
      taskId: 'sample-yt-2',
      taskTitle: 'Follow / Subscribe Channel @YouTube (Contoh)',
      platformId: 'youtube',
      eventType: 'created',
      fromStatus: null,
      toStatus: 'pending',
      rewardDelta: null,
      summary: 'Data contoh awal dimuat agar Anda dapat langsung mencoba alur dashboard.',
      occurredAt: hoursAgo(1.5)
    }
  ];

  return { tasks, rewardEntries, history };
}

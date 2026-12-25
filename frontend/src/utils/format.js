import { API_BASE_URL } from '../services/api';

export const SOCIAL_PLATFORMS = [
  { key: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@yourchannel' },
  { key: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@yourusername' },
  { key: 'telegram', label: 'Telegram', placeholder: 'https://t.me/yourusername' },
  { key: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/yourpage' },
];

export function getSocialLinkEntries(socialLinks) {
  if (!socialLinks || typeof socialLinks !== 'object') return [];
  return SOCIAL_PLATFORMS
    .filter(({ key }) => typeof socialLinks[key] === 'string' && socialLinks[key].trim())
    .map(({ key, label }) => ({ key, label, url: socialLinks[key].trim() }));
}

export function resolveMediaUrl(url) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  try {
    const origin = new URL(API_BASE_URL, window.location.origin).origin;
    return `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
  } catch {
    return url;
  }
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return null;
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return secs > 0 ? `${mins}:${String(secs).padStart(2, '0')}` : `${mins} min`;
  return `${secs}s`;
}

export function formatDate(isoString) {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export function slugifyClient(value) {
  return (value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function extractYouTubeIdPreview(input) {
  if (!input) return null;
  const raw = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  const match = raw.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?.*?v=|embed\/|shorts\/|live\/)|youtube-nocookie\.com\/embed\/)([A-Za-z0-9_-]{11})/
  );
  return match ? match[1] : null;
}

export function getDifficultyLabel(level) {
  if (!level) return null;
  const map = {
    beginner: 'Beginner',
    intermediate: 'Intermediate',
    advanced: 'Advanced',
  };
  return map[level.toLowerCase()] || level;
}

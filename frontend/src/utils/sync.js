/**
 * Real-time & cross-tab cache synchronization so edits in the Admin dashboard
 * immediately update any open public or admin sessions without manual reloads.
 */

import { API_BASE_URL } from '../services/api';

const CHANNEL_NAME = 'edu-portfolio-sync';
const STORAGE_KEY = 'edu-portfolio-sync-event';

let channel = null;
try {
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel(CHANNEL_NAME);
  }
} catch {
  channel = null;
}

const DEFAULT_KEYS = [
  ['courses'],
  ['course'],
  ['lessons'],
  ['lesson'],
  ['categories'],
  ['portfolio'],
  ['dashboard'],
];

/**
 * Notify all open browser tabs (and the current tab via QueryClient)
 * that content has changed and matching queries should refetch immediately.
 */
export function notifyContentUpdated(queryClient, keys = DEFAULT_KEYS) {
  if (queryClient) {
    keys.forEach((queryKey) => {
      queryClient.invalidateQueries({ queryKey });
    });
  }

  const payload = { keys, ts: Date.now() };
  try {
    if (channel) {
      channel.postMessage(payload);
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

/**
 * Subscribe a QueryClient to cross-tab content updates.
 * Returns a cleanup function for React effects.
 */
export function subscribeContentUpdates(queryClient) {
  const applyPayload = (payload) => {
    const keys = Array.isArray(payload?.keys) && payload.keys.length ? payload.keys : DEFAULT_KEYS;
    keys.forEach((queryKey) => {
      queryClient.invalidateQueries({ queryKey });
    });
  };

  const onMessage = (event) => {
    applyPayload(event.data);
  };

  const onStorage = (event) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      applyPayload(JSON.parse(event.newValue));
    } catch {
      applyPayload(null);
    }
  };

  if (channel) {
    channel.addEventListener('message', onMessage);
  }
  window.addEventListener('storage', onStorage);

  let eventSource = null;

  const openStream = () => {
    if (eventSource || typeof EventSource === 'undefined' || document.hidden) return;
    try {
      eventSource = new EventSource(`${API_BASE_URL}/events/stream`);
      eventSource.addEventListener('content_updated', (event) => {
        try {
          applyPayload(JSON.parse(event.data));
        } catch {
          applyPayload(null);
        }
      });
    } catch {
      eventSource = null;
    }
  };

  const closeStream = () => {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
  };

  // Close SSE while tab is hidden so background tabs don't exhaust HTTP/1.1
  // connection limits and stall API fetches in active tabs.
  const onVisibilityChange = () => {
    if (document.hidden) {
      closeStream();
    } else {
      openStream();
    }
  };

  openStream();
  document.addEventListener('visibilitychange', onVisibilityChange);

  return () => {
    if (channel) {
      channel.removeEventListener('message', onMessage);
    }
    window.removeEventListener('storage', onStorage);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    closeStream();
  };
}

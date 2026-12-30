import { isQuizState } from './quiz-state.js';

export const CHANNEL_NAME = 'nyarsquiz.sync.v1';

export const MESSAGE = Object.freeze({
  READY: 'ready',
  HEARTBEAT: 'heartbeat',
  BYE: 'bye',
  STATE: 'state',
});

export const HEARTBEAT_INTERVAL_MS = 2_000;
export const CONNECTION_TIMEOUT_MS = 10_000;

export function isSyncMessage(message) {
  if (!message || message.app !== CHANNEL_NAME) return false;

  switch (message.kind) {
    case MESSAGE.STATE:
      return isQuizState(message.state);
    case MESSAGE.READY:
    case MESSAGE.HEARTBEAT:
    case MESSAGE.BYE:
      return Number.isSafeInteger(message.rev) && message.rev >= 0;
    default:
      return false;
  }
}

/**
 * BroadcastChannel reaches same-origin tabs; postMessage also reaches the
 * specific popup if BroadcastChannel is unavailable. Revision checks in the
 * display make duplicate deliveries harmless.
 */
export function createTransport(browser = window) {
  const listeners = new Set();
  const origin = browser.location.origin;
  let channel = null;
  let peer = null;

  try {
    channel = new browser.BroadcastChannel(CHANNEL_NAME);
  } catch {
    // Direct same-origin window messaging remains available.
  }

  function deliver(message, source = null) {
    if (!isSyncMessage(message)) return;
    for (const listener of listeners) listener(message, source);
  }

  function onWindowMessage(event) {
    if (event.origin !== origin || !event.source) return;
    deliver(event.data, event.source);
  }

  browser.addEventListener('message', onWindowMessage);
  if (channel) {
    channel.onmessage = event => deliver(event.data);
  }

  function post(target, message) {
    try {
      if (target && !target.closed) target.postMessage(message, origin);
    } catch {
      // The window might have closed or navigated elsewhere.
    }
  }

  return {
    setPeer(target) {
      peer = target;
    },

    send(kind, payload, target = null) {
      const message = { app: CHANNEL_NAME, kind, ...payload };

      if (target) {
        post(target, message);
        return;
      }

      post(peer, message);
      channel?.postMessage(message);
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    close() {
      listeners.clear();
      channel?.close();
      browser.removeEventListener('message', onWindowMessage);
    },
  };
}

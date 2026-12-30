import { isQuizState } from './quiz-state.js';

export const STORAGE_KEY = 'nyarsquiz.state.v1';

export function decodeState(serialized) {
  try {
    const state = JSON.parse(serialized);
    return isQuizState(state) ? state : null;
  } catch {
    return null;
  }
}

/**
 * The controller writes the state. The display is a read-only consumer of
 * localStorage; it may keep its own sessionStorage copy as a refresh fallback.
 */
export function createStorage(browser = window) {
  function readFrom(key) {
    try {
      return decodeState(browser[key].getItem(STORAGE_KEY));
    } catch {
      return null;
    }
  }

  function writeTo(key, state) {
    try {
      browser[key].setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch {
      // Storage can be disabled or full; window messaging still works.
      return false;
    }
  }

  return {
    load() {
      const local = readFrom('localStorage');
      const session = readFrom('sessionStorage');

      if (!local) return session;
      if (!session) return local;
      return session.rev > local.rev ? session : local;
    },

    save(state) {
      const local = writeTo('localStorage', state);
      const session = writeTo('sessionStorage', state);
      return local || session;
    },

    saveDisplaySnapshot(state) {
      return writeTo('sessionStorage', state);
    },

    subscribe(listener) {
      function onStorage(event) {
        if (event.key !== STORAGE_KEY) return;
        try {
          if (event.storageArea !== browser.localStorage) return;
        } catch {
          return;
        }
        const state = decodeState(event.newValue);
        if (state) listener(state);
      }

      browser.addEventListener('storage', onStorage);
      return () => browser.removeEventListener('storage', onStorage);
    },
  };
}

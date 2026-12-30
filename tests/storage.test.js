import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMAND, createInitialState, reduceQuiz } from '../public/js/quiz-state.js';
import { STORAGE_KEY, createStorage, decodeState } from '../public/js/storage.js';

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  };
}

function browserFixture() {
  const listeners = new Map();
  return {
    localStorage: memoryStorage(),
    sessionStorage: memoryStorage(),
    addEventListener: (type, listener) => listeners.set(type, listener),
    removeEventListener: type => listeners.delete(type),
    emit: (type, event) => listeners.get(type)?.(event),
  };
}

test('published state survives a new storage adapter', () => {
  const browser = browserFixture();
  const state = reduceQuiz(createInitialState(), { type: COMMAND.START });
  assert.equal(createStorage(browser).save(state), true);
  assert.deepEqual(createStorage(browser).load(), state);
});

test('invalid data is ignored and newer session data is recovered', () => {
  const browser = browserFixture();
  const storage = createStorage(browser);
  browser.localStorage.setItem(STORAGE_KEY, 'not json');
  assert.equal(storage.load(), null);
  assert.equal(decodeState('{"version":1,"teams":[]}'), null);
  const state = createInitialState();
  storage.save(state);
  const next = reduceQuiz(state, { type: COMMAND.START });
  storage.saveDisplaySnapshot(next);
  assert.deepEqual(storage.load(), next);
  assert.deepEqual(decodeState(browser.localStorage.getItem(STORAGE_KEY)), state);
});

test('blocked localStorage falls back to sessionStorage', () => {
  const browser = browserFixture();
  Object.defineProperty(browser, 'localStorage', {
    get() { throw new Error('Storage disabled'); },
  });
  const state = createInitialState();
  const storage = createStorage(browser);
  assert.equal(storage.save(state), true);
  assert.deepEqual(storage.load(), state);
  Object.defineProperty(browser, 'sessionStorage', {
    get() { throw new Error('Storage disabled'); },
  });
  assert.equal(storage.save(state), false);
  assert.equal(storage.load(), null);
});

test('only valid quiz storage notifications reach the display', () => {
  const browser = browserFixture();
  const storage = createStorage(browser);
  const received = [];
  const unsubscribe = storage.subscribe(state => received.push(state));
  const state = createInitialState();
  browser.emit('storage', {
    key: STORAGE_KEY, storageArea: browser.localStorage, newValue: JSON.stringify(state),
  });
  browser.emit('storage', { key: 'other', storageArea: browser.localStorage, newValue: '{}' });
  browser.emit('storage', { key: STORAGE_KEY, storageArea: browser.localStorage, newValue: '{}' });
  assert.deepEqual(received, [state]);
  unsubscribe();
  browser.emit('storage', { key: STORAGE_KEY, storageArea: browser.localStorage, newValue: JSON.stringify(state) });
  assert.equal(received.length, 1);
});

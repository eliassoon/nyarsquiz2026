import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../public/js/quiz-state.js';
import { CHANNEL_NAME, MESSAGE, createTransport, isSyncMessage } from '../public/js/sync.js';

const ORIGIN = 'http://127.0.0.1:8765';
const status = (kind = MESSAGE.READY) => ({ app: CHANNEL_NAME, kind, rev: 0 });

function browserFixture() {
  const listeners = new Map();
  return {
    location: { origin: ORIGIN },
    addEventListener: (type, listener) => listeners.set(type, listener),
    removeEventListener: type => listeners.delete(type),
    emit: (type, event) => listeners.get(type)?.(event),
  };
}

test('protocol validates snapshots and heartbeat messages', () => {
  assert.ok(isSyncMessage(status()));
  assert.ok(isSyncMessage({ app: CHANNEL_NAME, kind: MESSAGE.STATE, state: createInitialState() }));
  assert.equal(isSyncMessage({ ...status(), rev: -1 }), false);
  assert.equal(isSyncMessage({ ...status(), kind: 'unknown' }), false);
  assert.equal(isSyncMessage({ app: CHANNEL_NAME, kind: MESSAGE.STATE, state: {} }), false);
});

test('direct popup messaging works without BroadcastChannel', () => {
  const control = browserFixture();
  const display = browserFixture();
  const controlTransport = createTransport(control);
  const displayTransport = createTransport(display);

  const controlProxy = {
    postMessage(data, origin) {
      assert.equal(origin, ORIGIN);
      control.emit('message', { data, origin, source: displayProxy });
    },
  };
  const displayProxy = {
    postMessage(data, origin) {
      assert.equal(origin, ORIGIN);
      display.emit('message', { data, origin, source: controlProxy });
    },
  };

  displayTransport.setPeer(controlProxy);
  const snapshot = createInitialState();
  const received = [];

  controlTransport.subscribe((message, source) => {
    if (message.kind === MESSAGE.READY) controlTransport.send(MESSAGE.STATE, { state: snapshot }, source);
  });
  displayTransport.subscribe(message => received.push(message.state));
  displayTransport.send(MESSAGE.READY, { rev: 0 });
  assert.deepEqual(received, [snapshot]);

  display.emit('message', { origin: 'https://other.invalid', source: controlProxy, data: status() });
  assert.equal(received.length, 1);
  controlTransport.close();
  displayTransport.close();
});

test('BroadcastChannel transports snapshots without a popup reference', async () => {
  const control = { ...browserFixture(), BroadcastChannel };
  const display = { ...browserFixture(), BroadcastChannel };
  const controlTransport = createTransport(control);
  const displayTransport = createTransport(display);
  try {
    const received = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('BroadcastChannel timed out')), 1_000);
      displayTransport.subscribe(message => {
        clearTimeout(timeout);
        resolve(message);
      });
    });
    const state = createInitialState();
    controlTransport.send(MESSAGE.STATE, { state });
    assert.deepEqual(await received, { app: CHANNEL_NAME, kind: MESSAGE.STATE, state });
  } finally {
    controlTransport.close();
    displayTransport.close();
  }
});

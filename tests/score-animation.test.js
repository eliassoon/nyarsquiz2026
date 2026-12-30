import test from 'node:test';
import assert from 'node:assert/strict';
import { SCORE_ANIMATION_DURATION_MS, createScoreAnimator, interpolateScore } from '../public/js/score-animation.js';

function createClock() {
  let time = 0;
  let nextId = 0;
  const callbacks = new Map();

  return {
    now: () => time,
    request(callback) {
      callbacks.set(++nextId, callback);
      return nextId;
    },
    cancel: id => callbacks.delete(id),
    advance(ms) {
      time += ms;
      const pending = [...callbacks.values()];
      callbacks.clear();
      pending.forEach(callback => callback(time));
    },
  };
}

test('interpolation starts and ends exactly and supports decreasing scores', () => {
  assert.equal(interpolateScore(0, 100, 0), 0);
  assert.equal(interpolateScore(0, 100, 1), 100);
  assert.equal(interpolateScore(0, 100, 0.5), 75);
  assert.equal(interpolateScore(100, 0, 0.5), 25);
  assert.equal(interpolateScore(-100, 100, 1), 100);
});

test('score animation completes after 1500 ms', () => {
  const clock = createClock();
  const values = [];
  const animator = createScoreAnimator({ initialValue: 0, clock, render: value => values.push(value) });
  animator.animateTo(200);
  clock.advance(SCORE_ANIMATION_DURATION_MS / 2);
  assert.equal(animator.value, 150);
  assert.equal(animator.active, true);
  clock.advance(SCORE_ANIMATION_DURATION_MS / 2);
  assert.equal(animator.value, 200);
  assert.equal(animator.active, false);
  assert.deepEqual(values, [150, 200]);
});

test('interrupting a count animation continues from the displayed value', () => {
  const clock = createClock();
  const animator = createScoreAnimator({ initialValue: 0, clock, render() {} });
  animator.animateTo(100);
  clock.advance(750);
  assert.equal(animator.value, 75);
  animator.animateTo(175);
  assert.equal(animator.value, 75);
  clock.advance(1500);
  assert.equal(animator.value, 175);
  animator.animateTo(0);
  animator.snap(50);
  clock.advance(1500);
  assert.equal(animator.value, 50);
});

test('reduced motion presents the final score immediately', () => {
  const animator = createScoreAnimator({ initialValue: 0, duration: 0, render() {}, clock: createClock() });
  animator.animateTo(200);
  assert.equal(animator.value, 200);
  assert.equal(animator.active, false);
});

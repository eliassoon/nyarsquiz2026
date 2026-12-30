import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMMAND, PHASE, SCORE_MODE, createInitialState, getWinner,
  isQuizState, projectScore, reduceQuiz,
} from '../public/js/quiz-state.js';

const start = () => reduceQuiz(createInitialState(), { type: COMMAND.START });
const award = (state, teamIndex, score) =>
  reduceQuiz(state, { type: COMMAND.UPDATE_SCORE, teamIndex, score });

test('initial state has two teams and a valid serializable snapshot', () => {
  const state = createInitialState();
  assert.ok(isQuizState(JSON.parse(JSON.stringify(state))));
  assert.equal(state.mode, PHASE.WELCOME);
  assert.deepEqual(state.teams.map(team => team.score), [0, 0]);
  assert.notStrictEqual(state.teams, createInitialState().teams);
  assert.equal(isQuizState({ ...state, teams: [null, null] }), false);
  assert.equal(isQuizState({ ...state, rev: -1 }), false);
});

test('team configuration preserves scores and validates names and colors', () => {
  const state = award(start(), 0, 100);
  const updated = reduceQuiz(state, {
    type: COMMAND.CONFIGURE_TEAMS,
    settings: [{ name: ' Guld ', color: '#AABBCC' }, { name: '', color: '#123456' }],
  });
  assert.deepEqual(updated.teams, [
    { name: 'Guld', color: '#aabbcc', score: 100 },
    { name: 'Lag 2', color: '#123456', score: 0 },
  ]);
  assert.equal(state.teams[0].name, 'Lag 1');
  assert.equal(updated.rev, state.rev + 1);
  assert.throws(() => reduceQuiz(state, {
    type: COMMAND.CONFIGURE_TEAMS,
    settings: [{ name: 'A', color: 'invalid' }, { name: 'B', color: '#123456' }],
  }), TypeError);
});

test('draft points project a total without mutating state', () => {
  const state = award(start(), 0, 150);
  const score = state.teams[0].score;
  assert.equal(projectScore(score, SCORE_MODE.ADD, '200'), 350);
  assert.equal(projectScore(score, SCORE_MODE.ADD, '-50'), 100);
  assert.equal(projectScore(score, SCORE_MODE.TOTAL, '23'), 23);
  assert.equal(projectScore(score, SCORE_MODE.TOTAL, '0'), 0);
  assert.equal(state.teams[0].score, 150);
  for (const invalid of ['', ' ', '1.5', 'Infinity', 'abc']) {
    assert.equal(projectScore(score, SCORE_MODE.ADD, invalid), null);
  }
  assert.equal(projectScore(Number.MAX_SAFE_INTEGER, SCORE_MODE.ADD, '1'), null);
});

test('publishing changes only the chosen team and records the action', () => {
  const state = award(start(), 0, 100);
  const next = award(state, 1, 150);
  assert.deepEqual(state.teams.map(team => team.score), [100, 0]);
  assert.deepEqual(next.teams.map(team => team.score), [100, 150]);
  assert.deepEqual(next.action, { type: 'score', team: 1, from: 0, to: 150 });
  assert.equal(next.rev, state.rev + 1);
  assert.strictEqual(award(next, 1, 150), next);
  assert.throws(() => award(next, 2, 100), TypeError);
  assert.throws(() => award(next, 0, 4.5), TypeError);
});

test('winner, tie, replay, resume and reset respect quiz phases', () => {
  const initial = createInitialState();
  assert.strictEqual(award(initial, 0, 100), initial);
  let state = award(award(start(), 0, 100), 1, 200);
  assert.equal(getWinner(state).teams[0].name, 'Lag 2');
  state = reduceQuiz(state, { type: COMMAND.FINISH });
  assert.equal(state.mode, PHASE.WINNER);
  assert.strictEqual(award(state, 0, 200), state);
  const replay = reduceQuiz(state, { type: COMMAND.REPLAY_WINNER });
  assert.equal(replay.rev, state.rev + 1);
  assert.equal(replay.action.type, 'finish');
  state = reduceQuiz(replay, { type: COMMAND.RESUME });
  state = award(state, 0, 200);
  assert.equal(getWinner(state).tie, true);
  assert.equal(getWinner(state).teams.length, 2);
  const negative = award(award(start(), 0, -50), 1, -25);
  assert.equal(getWinner(negative).score, -25);
  const reset = reduceQuiz(state, { type: COMMAND.RESET });
  assert.equal(reset.mode, PHASE.WELCOME);
  assert.deepEqual(reset.teams.map(team => team.score), [0, 0]);
  assert.deepEqual(reset.teams.map(team => team.color), state.teams.map(team => team.color));
});

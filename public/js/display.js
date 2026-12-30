import { PHASE, createInitialState, getWinner } from './quiz-state.js';
import { createStorage } from './storage.js';
import { HEARTBEAT_INTERVAL_MS, MESSAGE, createTransport } from './sync.js';
import { appendText, formatScore, getElement, setTeamColor } from './dom.js';
import { SCORE_ANIMATION_DURATION_MS, createScoreAnimator } from './score-animation.js';
import { createParticleField } from './particles.js';

const storage = createStorage();
const transport = createTransport();
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const animationDuration = reducedMotion ? 0 : SCORE_ANIMATION_DURATION_MS;
const effects = createParticleField(getElement('particles'), { reducedMotion });

let state = storage.load() ?? createInitialState();
let awaitingInitialSync = true;
let currentMode = null;
let winnerTimers = [];

const scenes = {
  [PHASE.WELCOME]: getElement('welcomeScene'),
  [PHASE.BOARD]: getElement('boardScene'),
  [PHASE.WINNER]: getElement('winnerScene'),
};

const teamViews = state.teams.map((team, index) => {
  const score = getElement(`tScore${index}`);
  const animator = createScoreAnimator({
    initialValue: team.score,
    duration: animationDuration,
    render(value) {
      const formatted = formatScore(value);
      score.textContent = formatted;
      const fontSize = Math.min(10.4, 64 / Math.max(4, formatted.length));
      score.style.setProperty('--num', `${fontSize}vw`);
    },
  });

  return {
    welcomeName: getElement(`wName${index}`),
    boardName: getElement(`tName${index}`),
    card: getElement(`card${index}`),
    animator,
    pulseTimer: null,
  };
});

function renderWinner() {
  const winner = getWinner(state);
  getElement('winnerHeading').textContent = winner.tie ? 'Oavgjort!' : 'Kvällens vinnare!';
  scenes[PHASE.WINNER].classList.toggle('tie', winner.tie);

  const names = getElement('winnerNames');
  names.replaceChildren();

  winner.teams.forEach(team => {
    const name = appendText(names, 'div', 'winner-name', team.name);
    const fontSize = Math.min(winner.tie ? 4.8 : 7, 130 / Math.max(14, team.name.length));
    setTeamColor(name, team.color);
    name.style.setProperty('--winner-size', `${fontSize}vw`);
  });

  getElement('winnerPoints').textContent = `${formatScore(winner.score)} poäng`;
}

function renderLayout() {
  state.teams.forEach((team, index) => {
    const row = teamViews[index];

    row.welcomeName.textContent = team.name;
    row.boardName.textContent = team.name;
    setTeamColor(row.welcomeName, team.color);
    setTeamColor(row.boardName, team.color);
    setTeamColor(row.card, team.color);

    const fontSize = Math.min(3.7, 85 / Math.max(15, team.name.length));
    row.boardName.style.setProperty('--name-size', `${fontSize}vw`);
  });

  if (currentMode !== state.mode) {
    for (const [mode, element] of Object.entries(scenes)) {
      element.hidden = mode !== state.mode;
    }

    currentMode = state.mode;
  }

  effects.setScene(state.mode, state.teams.map(team => team.color));
  if (state.mode === PHASE.WINNER) renderWinner();
}

function clearPulse(row) {
  clearTimeout(row.pulseTimer);
  row.card.classList.remove('awarded');
}

function snapScores() {
  teamViews.forEach((row, index) => {
    clearPulse(row);
    row.animator.snap(state.teams[index].score);
  });
}

function animateScore(index, target) {
  const row = teamViews[index];
  clearPulse(row);

  const oldValue = row.animator.value;
  if (oldValue === target) {
    row.animator.snap(target);
    return;
  }

  const bounds = row.card.getBoundingClientRect();
  const color = state.teams[index].color;
  const count = target > oldValue ? (reducedMotion ? 22 : 110) : 30;

  row.card.classList.add('awarded');
  effects.burst(
    (bounds.left + bounds.width / 2) / window.innerWidth,
    (bounds.top + bounds.height * 0.58) / window.innerHeight,
    [color, color, '#ffdf96'],
    count,
  );

  row.animator.animateTo(target);
  row.pulseTimer = setTimeout(() => {
    row.card.classList.remove('awarded');
  }, animationDuration + 400);
}

function clearCelebration() {
  winnerTimers.forEach(clearTimeout);
  winnerTimers = [];
  effects.clearCelebration();
}

function celebrate() {
  clearCelebration();
  const colors = getWinner(state).teams.map(team => team.color);
  effects.setWinner(colors);

  const burst = (x, y, index) => effects.burst(
    x, y,
    [colors[index % colors.length], '#f5d58b', '#fff2cf'],
    reducedMotion ? 25 : 130,
    { firework: true },
  );

  burst(0.23, 0.30, 0);
  burst(0.78, 0.32, 1);

  if (!reducedMotion) {
    const sequence = [
      { delay: 450, x: 0.48, y: 0.19 },
      { delay: 850, x: 0.12, y: 0.62 },
      { delay: 1050, x: 0.88, y: 0.61 },
      { delay: 1500, x: 0.50, y: 0.75 },
    ];

    winnerTimers = sequence.map(({ delay, x, y }, index) =>
      setTimeout(() => burst(x, y, index + 2), delay),
    );
  }
}

function applyState(next, { hydrate = false } = {}) {
  // A snapshot can arrive through storage, BroadcastChannel and postMessage.
  if (next.rev <= state.rev) return;

  const previous = state;
  state = next;
  storage.saveDisplaySnapshot(state);

  const modeChanged = previous.mode !== state.mode;
  if (previous.mode === PHASE.WINNER && state.mode !== PHASE.WINNER) {
    clearCelebration();
  }

  renderLayout();

  if (hydrate || modeChanged || state.mode !== PHASE.BOARD) {
    snapScores();
  } else {
    state.teams.forEach((team, index) => {
      if (team.score !== previous.teams[index].score) {
        animateScore(index, team.score);
      }
    });
  }

  if (state.mode === PHASE.WINNER) {
    if (!hydrate && (modeChanged || state.action.type === 'finish')) {
      celebrate();
    } else {
      effects.setWinner(getWinner(state).teams.map(team => team.color));
    }
  }
}

function sendStatus(kind) {
  transport.send(kind, { rev: state.rev });
}

function bindSyncEvents() {
  transport.setPeer(window.opener);

  transport.subscribe((message, source) => {
    if (message.kind !== MESSAGE.STATE) return;
    if (source && window.opener && source !== window.opener) return;

    const hydrate = awaitingInitialSync;
    awaitingInitialSync = false;
    applyState(message.state, { hydrate });
  });

  storage.subscribe(next => {
    if (next.rev <= state.rev) return;
    awaitingInitialSync = false;
    applyState(next);
  });

  window.addEventListener('pageshow', () => sendStatus(MESSAGE.READY));
  window.addEventListener('pagehide', () => sendStatus(MESSAGE.BYE));
  setInterval(() => sendStatus(MESSAGE.HEARTBEAT), HEARTBEAT_INTERVAL_MS);
}

function bindFullscreenControls() {
  const tv = getElement('tv');
  const fullscreen = getElement('fullscreen');
  let toolsTimer;

  function showTools() {
    clearTimeout(toolsTimer);
    tv.classList.add('tools');
    toolsTimer = setTimeout(() => tv.classList.remove('tools'), 2_200);
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      showTools();
    }
  }

  document.addEventListener('mousemove', showTools);
  document.addEventListener('keydown', event => {
    showTools();
    if (event.key.toLowerCase() === 'f' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      toggleFullscreen();
    }
  });

  fullscreen.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => {
    fullscreen.textContent = document.fullscreenElement ? 'Avsluta helskärm' : 'Helskärm ⛶';
  });

  showTools();
}

renderLayout();
snapScores();
if (state.mode === PHASE.WINNER) {
  effects.setWinner(getWinner(state).teams.map(team => team.color));
}

bindSyncEvents();
bindFullscreenControls();
sendStatus(MESSAGE.READY);

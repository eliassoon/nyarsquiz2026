import {
  COMMAND, PHASE, SCORE_MODE, createInitialState, getWinner, projectScore, reduceQuiz,
} from './quiz-state.js';
import { createStorage } from './storage.js';
import { CONNECTION_TIMEOUT_MS, MESSAGE, createTransport } from './sync.js';
import { formatScore } from './dom.js';
import { createControlView } from './control-view.js';

const storage = createStorage();
const transport = createTransport();
const view = createControlView();
const { elements, teams, presetButtons } = view;

let state = storage.load() ?? createInitialState();
let selectedTeam = 0;
let scoreMode = SCORE_MODE.ADD;
let displayWindow = null;
let lastSeen = null;

function getProjectedScore() {
  if (!elements.amount.validity.valid) return null;
  return projectScore(state.teams[selectedTeam].score, scoreMode, elements.amount.value);
}

function canPublish(total) {
  return (
    state.mode === PHASE.BOARD &&
    total !== null &&
    total !== state.teams[selectedTeam].score
  );
}

function updateProjection() {
  const total = getProjectedScore();
  view.renderProjection(total, canPublish(total), scoreMode);
}

function render() {
  view.render(state, selectedTeam);
  updateProjection();
}

function sendState(target = null) {
  transport.send(MESSAGE.STATE, { state }, target);
}

function dispatch(command) {
  const next = reduceQuiz(state, command);
  if (next === state) return false;

  state = next;
  view.showStorageStatus(storage.save(state));
  render();
  sendState();
  return true;
}

function setScoreMode(mode) {
  scoreMode = mode;
  view.renderScoreMode(mode);
  elements.amount.value = mode === SCORE_MODE.TOTAL
    ? String(state.teams[selectedTeam].score)
    : '';
  updateProjection();
}

function selectTeam(index) {
  selectedTeam = index;
  setScoreMode(scoreMode);
  render();
}

function updateConnectionStatus() {
  view.setConnection(lastSeen !== null && Date.now() - lastSeen < CONNECTION_TIMEOUT_MS);
}

function openDisplay() {
  if (displayWindow && !displayWindow.closed) {
    displayWindow.focus();
    sendState(displayWindow);
    return;
  }

  const url = new URL('./display.html', window.location.href);
  displayWindow = window.open(url.href, 'nyarsquiz-tv', 'popup,width=1280,height=720');

  if (!displayWindow) {
    view.notify('Webbläsaren blockerade fönstret. Tillåt popup-fönster och försök igen.', true);
    return;
  }

  transport.setPeer(displayWindow);
  displayWindow.focus();
}

function onDisplayMessage(message, source) {
  if (message.kind === MESSAGE.STATE) return;

  if (source && (!displayWindow || displayWindow.closed || source === displayWindow)) {
    displayWindow = source;
    transport.setPeer(source);
  }

  if (message.kind === MESSAGE.BYE) {
    lastSeen = null;
  } else {
    lastSeen = Date.now();
    if (message.kind === MESSAGE.READY || message.rev !== state.rev) sendState(source);
  }

  updateConnectionStatus();
}

function publishScore(event) {
  event.preventDefault();
  const total = getProjectedScore();
  if (!canPublish(total)) return;

  dispatch({ type: COMMAND.UPDATE_SCORE, teamIndex: selectedTeam, score: total });
  setScoreMode(SCORE_MODE.ADD);
  view.notify(`${state.teams[selectedTeam].name} har nu ${formatScore(total)} poäng.`);
}

function saveTeams() {
  dispatch({ type: COMMAND.CONFIGURE_TEAMS, settings: view.readSettings() });
  view.loadSettings(state);
  view.notify('Lagnamn och färger sparade.');
}

function startQuiz() {
  dispatch({ type: COMMAND.START, settings: view.readSettings() });
  view.loadSettings(state);
  elements.settings.open = false;
  view.notify('Quizet har startat.');
}

function finishQuiz() {
  const winner = getWinner(state);
  const score = formatScore(winner.score);
  const description = winner.tie
    ? `Det är oavgjort på ${score} poäng. Båda lagen firas på TV:n.`
    : `${winner.teams[0].name} vinner med ${score} poäng.`;

  view.confirm('Avsluta quizet?', description, 'Fira vinnaren', () => {
    dispatch({ type: COMMAND.FINISH });
    view.notify('Vinnarfirandet visas på TV:n.');
  });
}

function resetQuiz() {
  view.confirm(
    'Starta om quizet?',
    'Alla poäng nollställs och startskärmen visas. Lagnamn och färger behålls.',
    'Nollställ',
    () => {
      dispatch({ type: COMMAND.RESET });
      setScoreMode(SCORE_MODE.ADD);
      view.loadSettings(state);
      elements.settings.open = true;
      view.notify('Quizet har nollställts.');
    },
  );
}

function bindEvents() {
  teams.forEach((team, index) => {
    team.button.addEventListener('click', () => selectTeam(index));
  });

  presetButtons.forEach(button => {
    button.addEventListener('click', () => {
      elements.amount.value = button.dataset.value;
      updateProjection();
    });
  });

  elements.amount.addEventListener('input', updateProjection);
  elements.modeAdd.addEventListener('click', () => setScoreMode(SCORE_MODE.ADD));
  elements.modeTotal.addEventListener('click', () => setScoreMode(SCORE_MODE.TOTAL));
  elements.scoreForm.addEventListener('submit', publishScore);
  elements.openTv.addEventListener('click', openDisplay);
  elements.saveTeams.addEventListener('click', saveTeams);
  elements.startQuiz.addEventListener('click', startQuiz);
  elements.finishQuiz.addEventListener('click', finishQuiz);
  elements.resetQuiz.addEventListener('click', resetQuiz);

  elements.backBoard.addEventListener('click', () => {
    dispatch({ type: COMMAND.RESUME });
    view.notify('Poängtavlan visas igen.');
  });

  elements.replayWinner.addEventListener('click', () => {
    dispatch({ type: COMMAND.REPLAY_WINNER });
  });

  transport.subscribe(onDisplayMessage);
  setInterval(updateConnectionStatus, 1_000);
}

bindEvents();
view.loadSettings(state);
setScoreMode(SCORE_MODE.ADD);
elements.settings.open = state.mode === PHASE.WELCOME;
view.showStorageStatus(storage.save(state));
render();
sendState();
elements.startupNotice.hidden = true;

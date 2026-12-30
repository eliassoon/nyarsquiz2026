import { PHASE, SCORE_MODE, getWinner } from './quiz-state.js';
import { appendText, formatScore, getElement, setPressed, setTeamColor } from './dom.js';

const PHASE_LABEL = {
  [PHASE.WELCOME]: 'Startskärm',
  [PHASE.BOARD]: 'Poängtavla',
  [PHASE.WINNER]: 'Vinnarfirande',
};

export function createControlView() {
  const ids = [
    'startupNotice', 'setupNotice', 'connection', 'connectionText', 'openTv',
    'amount', 'amountRow', 'amountLabel', 'modeAdd', 'modeTotal', 'presets',
    'scoreForm', 'projected', 'publish', 'feedback', 'miniInner', 'phase',
    'settings', 'saveTeams', 'startQuiz', 'finishQuiz', 'backBoard',
    'replayWinner', 'storageStatus', 'resetQuiz', 'confirmDialog', 'dialogTitle',
    'dialogText', 'dialogCancel', 'dialogConfirm',
  ];

  const elements = Object.fromEntries(ids.map(id => [id, getElement(id)]));
  const teams = [0, 1].map(index => ({
    button: getElement(`teamButton${index}`),
    name: getElement(`cName${index}`),
    score: getElement(`cScore${index}`),
    nameInput: getElement(`name${index}`),
    colorInput: getElement(`color${index}`),
  }));
  const presetButtons = [...elements.presets.querySelectorAll('button[data-value]')];
  let feedbackTimer;
  let confirmAction;

  elements.dialogCancel.addEventListener('click', () => elements.confirmDialog.close('cancel'));
  elements.dialogConfirm.addEventListener('click', () => elements.confirmDialog.close('confirm'));

  elements.confirmDialog.addEventListener('close', () => {
    const action = confirmAction;
    confirmAction = null;
    if (elements.confirmDialog.returnValue === 'confirm') action?.();
  });

  function renderMiniature(state) {
    const container = elements.miniInner;
    container.replaceChildren();
    appendText(container, 'div', 'mini-star', '✦');

    if (state.mode === PHASE.WINNER) {
      const winner = getWinner(state);
      appendText(container, 'div', 'mini-title', winner.tie ? 'Oavgjort!' : 'Kvällens vinnare!');
      const names = appendText(container, 'div', 'mini-team', winner.teams.map(team => team.name).join(' & '));
      setTeamColor(names, winner.tie ? '#f3d697' : winner.teams[0].color);
      appendText(container, 'div', 'mini-title', `${formatScore(winner.score)} poäng`);
      return;
    }

    if (state.mode === PHASE.WELCOME) {
      appendText(container, 'div', 'mini-title', 'Gott nytt år!');
      appendText(container, 'div', 'mini-sub', 'Välkomna till kvällens nyårsquiz');
    } else {
      appendText(container, 'div', 'mini-title', 'Nyårsquiz');
    }

    const teamList = appendText(container, 'div', 'mini-teams', '');
    state.teams.forEach(team => {
      const item = appendText(teamList, 'div', 'mini-team', team.name);
      setTeamColor(item, team.color);
      if (state.mode === PHASE.BOARD) {
        appendText(item, 'strong', '', formatScore(team.score));
      }
    });
  }

  return {
    elements,
    teams,
    presetButtons,

    render(state, selectedTeam) {
      state.teams.forEach((team, index) => {
        const row = teams[index];
        row.name.textContent = team.name;
        row.score.textContent = formatScore(team.score);
        setTeamColor(row.button, team.color);
        setPressed(row.button, index === selectedTeam, 'selected');
      });

      elements.setupNotice.hidden = state.mode !== PHASE.WELCOME;
      elements.phase.textContent = PHASE_LABEL[state.mode];
      elements.startQuiz.hidden = state.mode !== PHASE.WELCOME;
      elements.finishQuiz.hidden = state.mode !== PHASE.BOARD;
      elements.backBoard.hidden = state.mode !== PHASE.WINNER;
      elements.replayWinner.hidden = state.mode !== PHASE.WINNER;
      renderMiniature(state);
    },

    renderScoreMode(mode) {
      const adding = mode === SCORE_MODE.ADD;
      setPressed(elements.modeAdd, adding);
      setPressed(elements.modeTotal, !adding);
      elements.presets.hidden = !adding;
      elements.amountRow.classList.toggle('total-mode', !adding);
      elements.amountLabel.textContent = adding ? 'Eget antal' : 'Ny totalsumma';
      elements.publish.textContent = adding ? 'Publicera poäng' : 'Publicera totalpoäng';
    },

    renderProjection(total, canPublish, mode) {
      elements.projected.textContent = total === null ? '—' : formatScore(total);
      elements.publish.disabled = !canPublish;

      presetButtons.forEach(button => {
        const active =
          mode === SCORE_MODE.ADD &&
          elements.amount.value !== '' &&
          Number(elements.amount.value) === Number(button.dataset.value);

        setPressed(button, active);
      });
    },

    loadSettings(state) {
      state.teams.forEach((team, index) => {
        teams[index].nameInput.value = team.name;
        teams[index].colorInput.value = team.color;
      });
    },

    readSettings() {
      return teams.map(team => ({
        name: team.nameInput.value,
        color: team.colorInput.value,
      }));
    },

    setConnection(connected) {
      elements.connection.classList.toggle('online', connected);
      const text = connected ? 'TV ansluten' : 'TV ej ansluten';
      if (elements.connectionText.textContent !== text) {
        elements.connectionText.textContent = text;
      }
    },

    showStorageStatus(saved) {
      elements.storageStatus.textContent = saved
        ? 'Poängen sparas lokalt i webbläsaren.'
        : 'Lokal lagring är blockerad. Låt kontrollpanelen vara öppen.';
    },

    notify(text, error = false) {
      clearTimeout(feedbackTimer);
      elements.feedback.textContent = text;
      elements.feedback.classList.toggle('error', error);
      feedbackTimer = setTimeout(() => {
        elements.feedback.textContent = '';
      }, 5_000);
    },

    confirm(title, description, label, action) {
      elements.dialogTitle.textContent = title;
      elements.dialogText.textContent = description;
      elements.dialogConfirm.textContent = label;
      confirmAction = action;
      elements.confirmDialog.returnValue = '';
      elements.confirmDialog.showModal();
      elements.dialogCancel.focus();
    },
  };
}

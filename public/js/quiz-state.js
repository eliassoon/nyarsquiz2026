/**
 * The quiz domain. These functions are independent of the DOM and web storage.
 * Every accepted command returns a new, serializable snapshot.
 */

export const PHASE = Object.freeze({
  WELCOME: 'welcome',
  BOARD: 'board',
  WINNER: 'winner',
});

export const SCORE_MODE = Object.freeze({
  ADD: 'add',
  TOTAL: 'total',
});

export const COMMAND = Object.freeze({
  CONFIGURE_TEAMS: 'configure-teams',
  START: 'start',
  UPDATE_SCORE: 'update-score',
  FINISH: 'finish',
  RESUME: 'resume',
  REPLAY_WINNER: 'replay-winner',
  RESET: 'reset',
});

export const TEAM_COUNT = 2;
export const MAX_NAME_LENGTH = 60;
export const STATE_VERSION = 1;

const DEFAULT_TEAMS = [
  { name: 'Lag 1', color: '#49d9c2', score: 0 },
  { name: 'Lag 2', color: '#ef80b8', score: 0 },
];

const colorPattern = /^#[0-9a-f]{6}$/i;
const validPhases = new Set(Object.values(PHASE));

export function createInitialState() {
  return {
    version: STATE_VERSION,
    rev: 0,
    mode: PHASE.WELCOME,
    teams: DEFAULT_TEAMS.map(team => ({ ...team })),
    action: { type: 'init' },
  };
}

export function isQuizState(state) {
  return Boolean(
    state &&
    state.version === STATE_VERSION &&
    Number.isSafeInteger(state.rev) &&
    state.rev >= 0 &&
    validPhases.has(state.mode) &&
    Array.isArray(state.teams) &&
    state.teams.length === TEAM_COUNT &&
    state.teams.every(team =>
      team &&
      typeof team.name === 'string' &&
      team.name.trim().length > 0 &&
      team.name.length <= MAX_NAME_LENGTH &&
      typeof team.color === 'string' &&
      colorPattern.test(team.color) &&
      Number.isSafeInteger(team.score),
    ) &&
    state.action &&
    typeof state.action.type === 'string',
  );
}

export function getWinner(state) {
  const bestScore = Math.max(...state.teams.map(team => team.score));
  const teams = state.teams.filter(team => team.score === bestScore);

  return { tie: teams.length > 1, teams, score: bestScore };
}

/**
 * Convert a draft into its projected total. Invalid, fractional and overflowing
 * values return null. Negative scores are allowed for corrections.
 */
export function projectScore(currentScore, mode, rawValue) {
  if (
    !Number.isSafeInteger(currentScore) ||
    !Object.values(SCORE_MODE).includes(mode) ||
    typeof rawValue !== 'string' ||
    rawValue.trim() === ''
  ) {
    return null;
  }

  const value = Number(rawValue);
  if (!Number.isSafeInteger(value)) return null;

  const total = mode === SCORE_MODE.TOTAL ? value : currentScore + value;
  return Number.isSafeInteger(total) ? total : null;
}

function configureTeams(teams, settings) {
  if (!Array.isArray(settings) || settings.length !== TEAM_COUNT) {
    throw new TypeError('Expected settings for exactly two teams.');
  }

  return teams.map((team, index) => {
    const { name, color } = settings[index] ?? {};
    if (typeof name !== 'string' || typeof color !== 'string' || !colorPattern.test(color)) {
      throw new TypeError('Invalid team settings.');
    }

    return {
      ...team,
      name: name.trim().slice(0, MAX_NAME_LENGTH) || DEFAULT_TEAMS[index].name,
      color: color.toLowerCase(),
    };
  });
}

function commit(state, changes, action) {
  return { ...state, ...changes, rev: state.rev + 1, action };
}

/**
 * No-op commands return the same state reference; invalid input is rejected.
 * Only the control panel calls this reducer.
 */
export function reduceQuiz(state, command) {
  switch (command.type) {
    case COMMAND.CONFIGURE_TEAMS: {
      const teams = configureTeams(state.teams, command.settings);
      return commit(state, { teams }, { type: 'settings' });
    }

    case COMMAND.START: {
      if (state.mode !== PHASE.WELCOME) return state;

      const teams = command.settings
        ? configureTeams(state.teams, command.settings)
        : state.teams;

      return commit(state, { mode: PHASE.BOARD, teams }, { type: 'start' });
    }

    case COMMAND.UPDATE_SCORE: {
      if (state.mode !== PHASE.BOARD) return state;

      const { teamIndex, score } = command;
      if (
        !Number.isInteger(teamIndex) ||
        teamIndex < 0 ||
        teamIndex >= TEAM_COUNT ||
        !Number.isSafeInteger(score)
      ) {
        throw new TypeError('Invalid score update.');
      }

      const previousScore = state.teams[teamIndex].score;
      if (score === previousScore) return state;

      const teams = state.teams.map((team, index) =>
        index === teamIndex ? { ...team, score } : team,
      );

      return commit(state, { teams }, {
        type: 'score',
        team: teamIndex,
        from: previousScore,
        to: score,
      });
    }

    case COMMAND.FINISH:
      if (state.mode !== PHASE.BOARD) return state;
      return commit(state, { mode: PHASE.WINNER }, { type: 'finish' });

    case COMMAND.RESUME:
      if (state.mode !== PHASE.WINNER) return state;
      return commit(state, { mode: PHASE.BOARD }, { type: 'resume' });

    case COMMAND.REPLAY_WINNER:
      if (state.mode !== PHASE.WINNER) return state;
      return commit(state, {}, { type: 'finish' });

    case COMMAND.RESET:
      return commit(state, {
        mode: PHASE.WELCOME,
        teams: state.teams.map(team => ({ ...team, score: 0 })),
      }, { type: 'reset' });

    default:
      throw new TypeError(`Unknown quiz command: ${command.type}`);
  }
}

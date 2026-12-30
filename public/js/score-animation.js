export const SCORE_ANIMATION_DURATION_MS = 1_500;

export function interpolateScore(from, to, progress) {
  const p = Math.min(1, Math.max(0, progress));
  if (p === 0) return from;
  if (p === 1) return to;

  const eased = 1 - (1 - p) ** 2;
  const value = Math.round(from * (1 - eased) + to * eased);

  // Avoid floating-point overshoot even near the safe-integer limits.
  return Math.max(Math.min(from, to), Math.min(Math.max(from, to), value));
}

const browserClock = {
  now: () => performance.now(),
  request: callback => requestAnimationFrame(callback),
  cancel: id => cancelAnimationFrame(id),
};

/**
 * One animator per team. If another score arrives before the current animation
 * finishes, the next animation starts at the number currently on screen.
 */
export function createScoreAnimator({
  initialValue,
  render,
  duration = SCORE_ANIMATION_DURATION_MS,
  clock = browserClock,
}) {
  let value = initialValue;
  let frameId = null;

  function cancel() {
    if (frameId !== null) clock.cancel(frameId);
    frameId = null;
  }

  function set(valueToRender) {
    value = valueToRender;
    render(value);
  }

  return {
    get value() {
      return value;
    },

    get active() {
      return frameId !== null;
    },

    cancel,

    snap(target) {
      cancel();
      set(target);
    },

    animateTo(target) {
      cancel();
      const from = value;

      if (from === target || duration <= 0) {
        set(target);
        return;
      }

      const start = clock.now();
      function tick(now) {
        const progress = Math.min(1, (now - start) / duration);
        set(interpolateScore(from, target, progress));

        frameId = progress < 1 ? clock.request(tick) : null;
      }

      frameId = clock.request(tick);
    },
  };
}

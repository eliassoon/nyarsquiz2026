import { PHASE } from './quiz-state.js';

const GOLD = '#dfb66e';
const LIGHT_GOLD = '#fff0c0';
const MAX_DEVICE_PIXEL_RATIO = 2;

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function pick(values) {
  return values[Math.floor(Math.random() * values.length)];
}

function drawStar(context, x, y, radius) {
  context.beginPath();
  context.moveTo(x - radius, y);
  context.quadraticCurveTo(x, y, x, y - radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.quadraticCurveTo(x, y, x, y + radius);
  context.quadraticCurveTo(x, y, x - radius, y);
  context.fill();
}

/**
 * Canvas-only presentation effects. The quiz state and score animations do not
 * depend on this module, so the display remains usable without Canvas 2D.
 */
export function createParticleField(canvas, { reducedMotion = false } = {}) {
  const context = canvas.getContext('2d');

  if (!context) {
    return { setScene() {}, setWinner() {}, clearCelebration() {}, burst() {} };
  }

  let width = 0;
  let height = 0;
  let mode = PHASE.WELCOME;
  let teamColors = [];
  let winnerColors = [];
  let ambient = [];
  let particles = [];
  let lastFrameTime = null;
  let nextConfettiTime = 0;

  function createAmbientParticle() {
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      radius: randomBetween(0.6, 2.1),
      speed: randomBetween(3, 14),
      phase: randomBetween(0, Math.PI * 2),
      twinkleSpeed: randomBetween(0.5, 1.6),
      tone: Math.random(),
    };
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_PIXEL_RATIO);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    const ambientCount = reducedMotion
      ? 30
      : Math.min(125, Math.max(60, Math.round(width * height / 16_000)));

    ambient = Array.from({ length: ambientCount }, createAmbientParticle);
  }

  function burst(normalizedX, normalizedY, colors, count, { firework = false } = {}) {
    const scale = Math.min(width, height) / 850;

    for (let index = 0; index < count; index += 1) {
      const direction = randomBetween(0, Math.PI * 2);
      const speed = randomBetween(firework ? 55 : 35, firework ? 320 : 230) * scale;

      particles.push({
        x: normalizedX * width + randomBetween(-12, 12),
        y: normalizedY * height + randomBetween(-10, 10),
        vx: Math.cos(direction) * speed,
        vy: Math.sin(direction) * speed,
        lifetime: randomBetween(0.65, firework ? 2.45 : 1.65),
        age: 0,
        radius: randomBetween(1.1, firework ? 4.7 : 3.9) * Math.max(0.7, scale),
        color: pick(colors),
        gravity: firework ? 75 : 105,
        spin: randomBetween(-5, 5),
        angle: randomBetween(0, 7),
        kind: firework && Math.random() < 0.3 ? 'confetti' : 'spark',
        trail: firework,
      });
    }
  }

  function addConfetti() {
    const colors = [...winnerColors, '#e8c27d', '#fff0ce'];

    for (let index = 0; index < 4; index += 1) {
      particles.push({
        x: randomBetween(0, width),
        y: -10,
        vx: randomBetween(-22, 22),
        vy: randomBetween(30, 75),
        lifetime: randomBetween(7, 11),
        age: 0,
        radius: randomBetween(2, 4.8),
        color: pick(colors),
        gravity: 3,
        spin: randomBetween(-3, 3),
        angle: randomBetween(0, 6),
        kind: Math.random() < 0.55 ? 'confetti' : 'spark',
        trail: false,
      });
    }
  }

  function drawAmbient(now, delta) {
    for (const particle of ambient) {
      if (!reducedMotion) {
        particle.y -= particle.speed * delta;
        if (particle.y < -6) {
          particle.y = height + 6;
          particle.x = Math.random() * width;
        }
      }

      const edgeRatio = Math.abs(particle.x - width / 2) / (width / 2);
      const useTeamColor = mode === PHASE.BOARD && particle.tone < 0.7;

      context.fillStyle = useTeamColor
        ? teamColors[particle.x < width / 2 ? 0 : 1] ?? GOLD
        : particle.tone > 0.85 ? LIGHT_GOLD : GOLD;

      const twinkle = reducedMotion
        ? 0.5
        : 0.5 + 0.5 * Math.sin(now / 1_000 * particle.twinkleSpeed + particle.phase);

      context.globalAlpha = (0.15 + 0.42 * twinkle)
        * (mode === PHASE.BOARD ? 0.8 : 1)
        * (edgeRatio * 0.35 + 0.65);

      if (particle.radius > 1.5) {
        drawStar(context, particle.x, particle.y, particle.radius * 1.6);
      } else {
        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawParticle(particle, alpha) {
    context.globalAlpha = alpha;
    context.fillStyle = particle.color;

    if (particle.trail && particle.age < 0.85) {
      context.strokeStyle = particle.color;
      context.lineWidth = Math.max(0.6, particle.radius * 0.45);
      context.globalAlpha = alpha * 0.35;
      context.beginPath();
      context.moveTo(particle.x, particle.y);
      context.lineTo(particle.x - particle.vx * 0.052, particle.y - particle.vy * 0.052);
      context.stroke();
      context.globalAlpha = alpha;
    }

    if (particle.kind === 'confetti') {
      context.save();
      context.translate(particle.x, particle.y);
      context.rotate(particle.angle);
      const { radius } = particle;
      context.fillRect(-radius, -radius * 0.42, radius * 2, radius * 0.84);
      context.restore();
    } else {
      const radius = particle.radius * (0.75 + 0.3 * Math.sin(particle.age * 25));
      drawStar(context, particle.x, particle.y, radius);
    }
  }

  function updateParticles(delta) {
    for (let index = particles.length - 1; index >= 0; index -= 1) {
      const particle = particles[index];
      particle.age += delta;

      if (particle.age >= particle.lifetime || particle.y > height + 30) {
        particles.splice(index, 1);
        continue;
      }

      particle.vx *= 0.985 ** (delta * 60);
      particle.vy += particle.gravity * delta;
      particle.x += particle.vx * delta;
      particle.y += particle.vy * delta;
      particle.angle += particle.spin * delta;

      const alpha = Math.min(1, (particle.lifetime - particle.age) / 0.45);
      drawParticle(particle, alpha);
    }
  }

  function drawFrame(now) {
    const delta = lastFrameTime === null ? 0 : Math.min(0.045, (now - lastFrameTime) / 1_000);
    lastFrameTime = now;

    context.clearRect(0, 0, width, height);
    drawAmbient(now, delta);

    if (mode === PHASE.WINNER && winnerColors.length && !reducedMotion && now > nextConfettiTime) {
      addConfetti();
      nextConfettiTime = now + 125;
    }

    updateParticles(delta);
    context.globalAlpha = 1;
    requestAnimationFrame(drawFrame);
  }

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(drawFrame);

  return {
    burst,

    setScene(nextMode, colors) {
      if (mode !== nextMode) particles = [];
      mode = nextMode;
      teamColors = colors;
    },

    setWinner(colors) {
      winnerColors = colors;
      nextConfettiTime = 0;
    },

    clearCelebration() {
      winnerColors = [];
      particles = [];
    },
  };
}

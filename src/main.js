const scenes = [
  { id: 'origin', name: 'ORIGIN' },
  { id: 'intrusion', name: 'INTRUSION' },
  { id: 'growth', name: 'GROWTH' },
  { id: 'return', name: 'RETURN' },
];
const poster = document.querySelector('.poster');
const number = document.querySelector('.scene-number');
const name = document.querySelector('.scene-name');
const units = [...document.querySelectorAll('.crane-unit')];
const shadows = units.map(unit => {
  const shadow = document.createElement('img');
  shadow.src = unit.querySelector('img').src;
  shadow.className = `crane-shadow ${unit.classList[1]}`;
  shadow.alt = '';
  shadow.setAttribute('aria-hidden', 'true');
  unit.before(shadow);
  return shadow;
});
const wind = document.createElement('canvas');
wind.className = 'wind-field';
wind.setAttribute('aria-hidden', 'true');
poster.append(wind);
const ctx = wind.getContext('2d');

// Tuned in poster-width units; each group has its own pendulum response.
const PHYSICS = {
  windFilter: 5.2, accelerationInfluence: 0.08, windScale: 420,
  gustDecay: .82, idle: 0.08, maxAngle: 9, maxShift: .19,
  groups: [
    { mass: 1.18, stiffness: 1.05, damping: 1.15, response: .82, lift: .65, phase: .4, proximity: .7 },
    { mass: .88, stiffness: .92, damping: 1.05, response: 1.02, lift: .9, phase: 2.2, proximity: 1.0 },
    { mass: 1.3, stiffness: 1.2, damping: 1.25, response: .92, lift: .75, phase: 3.5, proximity: .88 },
    { mass: .82, stiffness: .9, damping: .98, response: 1.12, lift: 1.0, phase: 5.1, proximity: 1.08 },
    { mass: 1.55, stiffness: 1.3, damping: 1.2, response: .66, lift: .48, phase: 1.3, proximity: .56 },
  ].map(p => ({ ...p, positionX: 0, positionY: 0, velocityX: 0, velocityY: 0, rotation: 0, angularVelocity: 0 })),
};
const sceneNumber = { current: 0, transitioning: false };
let flowStep = 0;
let pointer = null;
let filteredWind = { x: 0, y: 0 };
let previousWind = { x: 0, y: 0 };
let windAcceleration = { x: 0, y: 0 };
let windLines = [];
let lastFrame = performance.now();

function sizeWind() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  wind.width = Math.round(poster.clientWidth * dpr);
  wind.height = Math.round(poster.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
sizeWind();
new ResizeObserver(sizeWind).observe(poster);

poster.addEventListener('pointermove', event => {
  if (poster.dataset.poster !== 'crane') { pointer = null; return; }
  const rect = poster.getBoundingClientRect();
  const now = performance.now();
  const pos = { x: event.clientX - rect.left, y: event.clientY - rect.top, t: now };
  if (poster.dataset.poster === 'crane' && pointer && sceneNumber.current >= 1 && sceneNumber.current <= 2) {
    const dt = Math.max(.008, Math.min((now - pointer.t) / 1000, .08));
    const vx = (pos.x - pointer.x) / dt / Math.max(rect.width, 1);
    const vy = (pos.y - pointer.y) / dt / Math.max(rect.height, 1);
    const speed = Math.hypot(vx, vy);
    const strength = Math.min(speed / .8, 1.6);
    const target = { x: speed ? vx / speed * strength : 0, y: speed ? vy / speed * strength : 0 };
    // Smoothing occurs in the frame loop; acceleration contributes to gusts.
    windAcceleration = { x: (target.x - previousWind.x) / dt, y: (target.y - previousWind.y) / dt };
    previousWind = target;
    pointer = pos;
    if (speed > .12) {
      windLines.push({ x: pos.x, y: pos.y, dx: vx * dt * rect.width * .7, dy: vy * dt * rect.height * .7, life: 1 });
      if (windLines.length > 12) windLines.shift();
    }
    pointer.strength = strength;
  } else pointer = pos;
});

function drawLines(w, h, dt) {
  ctx.clearRect(0, 0, w, h);
  if (poster.dataset.poster !== 'crane' || sceneNumber.current < 1 || sceneNumber.current > 2) { windLines = []; return; }
  for (const line of windLines) {
    ctx.beginPath();
    ctx.moveTo(line.x - line.dx * .7, line.y - line.dy * .7);
    ctx.quadraticCurveTo(line.x, line.y, line.x + line.dx, line.y + line.dy);
    ctx.strokeStyle = `rgba(238,234,222,${line.life * .10})`;
    ctx.lineWidth = .6;
    ctx.stroke();
    line.life *= Math.exp(-2.4 * dt);
  }
  windLines = windLines.filter(line => line.life > .025);
}

function animate(now) {
  const dt = Math.min((now - lastFrame) / 1000, .033);
  lastFrame = now;
  if (poster.dataset.poster === 'bandage') {
    ctx.clearRect(0, 0, wind.width, wind.height);
    windLines = [];
    units.forEach((unit, i) => {
      unit.style.transform = 'translate3d(0,0,0) rotate(0deg) scale(1)';
      shadows[i].style.opacity = '0';
    });
    requestAnimationFrame(animate);
    return;
  }
  if (poster.dataset.poster === 'frog' || poster.dataset.poster === 'nest') {
    ctx.clearRect(0, 0, wind.width, wind.height);
    windLines = [];
    units.forEach((unit, i) => {
      unit.style.transform = 'translate3d(0,0,0) rotate(0deg) scale(1)';
      shadows[i].style.opacity = '0';
    });
    requestAnimationFrame(animate);
    return;
  }
  const active = sceneNumber.current >= 1 && sceneNumber.current <= 2;
  const alpha = 1 - Math.exp(-PHYSICS.windFilter * dt);
  const inputX = active && pointer ? (pointer.strength || 0) * Math.sign(previousWind.x) : 0;
  const inputY = active && pointer ? (pointer.strength || 0) * Math.sign(previousWind.y) : 0;
  filteredWind.x += (inputX - filteredWind.x) * alpha;
  filteredWind.y += (inputY - filteredWind.y) * alpha;
  filteredWind.x *= Math.exp(-PHYSICS.gustDecay * dt);
  filteredWind.y = (filteredWind.y - .12 * dt) * Math.exp(-PHYSICS.gustDecay * dt);

  const width = poster.clientWidth;
  const height = poster.clientHeight;
  const posterRect = poster.getBoundingClientRect();
  PHYSICS.groups.forEach((p, i) => {
    const unit = units[i];
    if (!unit) return;
    const cx = unit.offsetLeft + unit.offsetWidth / 2;
    const cy = unit.offsetTop + unit.offsetHeight / 2;
    let proximity = 1;
    if (pointer && active) {
      const dx = (pointer.x - cx) / width;
      const dy = (pointer.y - cy) / height;
      proximity = .38 + .82 * Math.exp(-(dx * dx + dy * dy) / .12);
    }
    const gustX = filteredWind.x + windAcceleration.x * PHYSICS.accelerationInfluence * dt;
    const gustY = filteredWind.y + windAcceleration.y * PHYSICS.accelerationInfluence * dt;
    const noise = Math.sin(now / 1700 + p.phase) * PHYSICS.idle;
    const ax = (gustX * PHYSICS.windScale * p.response * proximity + noise - p.stiffness * p.positionX - p.damping * p.velocityX) / p.mass;
    const ay = (gustY * PHYSICS.windScale * p.lift * proximity - p.stiffness * .62 * p.positionY - p.damping * .8 * p.velocityY) / p.mass;
    p.velocityX += ax * dt; p.positionX += p.velocityX * dt;
    p.velocityY += ay * dt; p.positionY += p.velocityY * dt;
    const limitX = width * PHYSICS.maxShift;
    const limitY = height * .15;
    p.positionX = Math.max(-limitX, Math.min(limitX, p.positionX));
    p.positionY = Math.max(-limitY, Math.min(height * .025, p.positionY));
    const targetRotation = Math.max(-PHYSICS.maxAngle, Math.min(PHYSICS.maxAngle, p.velocityX * .045 + gustX * 3));
    p.angularVelocity += (targetRotation - p.rotation) * 5 * dt - p.angularVelocity * 3.8 * dt;
    p.rotation += p.angularVelocity * dt;
    const depth = Math.max(.94, Math.min(1.06, 1 + (Math.abs(p.positionX) / width) * .10 - p.positionY / height * .06));
    unit.style.transform = `translate3d(${p.positionX}px,${p.positionY}px,0) rotate(${p.rotation}deg) scale(${depth})`;
    const distance = Math.hypot(p.positionX / width, p.positionY / height);
    const speed = Math.hypot(p.velocityX, p.velocityY);
    const contact = Math.max(.12, 1 - distance * 3.2);
    const shadow = shadows[i];
    shadow.style.opacity = String(active ? .86 * contact : 0);
    shadow.style.filter = `blur(${1.6 + distance * 12 + Math.min(speed * .008, 2)}px) sepia(.35) brightness(.17)`;
    shadow.style.transform = `translate3d(${p.positionX * .72 + 14}px,${p.positionY * .68 + 18}px,0) rotate(${p.rotation * .45}deg) scale(${1 + distance * .08})`;
  });
  drawLines(width, poster.clientHeight, dt);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

poster.addEventListener('click', () => {
  if (sceneNumber.transitioning) return;
  sceneNumber.transitioning = true;
  poster.classList.add('flow-changing');
  window.setTimeout(() => {
    flowStep = flowStep === 6 ? 7 : flowStep === 7 ? 4 : flowStep + 1;
    poster.dataset.step = String(flowStep);
    poster.classList.remove('flow-changing');
    poster.classList.add('flow-arriving');
    // Keep the crane spring system active only in its own poster.
    sceneNumber.current = poster.dataset.poster === 'crane'
      ? (flowStep === 3 || flowStep === 7 ? 1 : flowStep === 4 ? 2 : flowStep === 5 ? 1 : 0)
      : 0;
    const labels = [ '', 'IMAGE', 'TITLE', 'INTRUSION', 'GROWTH', 'INTRUSION', 'RETURN', 'INTRUSION' ];
    number.textContent = String(flowStep).padStart(2, '0');
    name.textContent = labels[flowStep];
    const revealDuration = flowStep === 4 ? 2200 : flowStep === 1 ? 1400 : 1200;
    window.setTimeout(() => {
      poster.classList.remove('flow-arriving');
      sceneNumber.transitioning = false;
    }, revealDuration);
  }, 250);
});

// Share the existing click sequence between poster chapters. The bandage scene
// has static object layers and intentionally never receives the mouse wind.
const posterNav = document.querySelector('.poster-nav');
const navStatus = document.querySelector('.poster-nav-status');
const issueCode = document.querySelector('.issue-code');
let navStatusTimer = 0;
posterNav.addEventListener('click', event => {
  const button = event.target.closest('button[data-poster]');
  if (!button) return;

  if (button.dataset.poster !== 'crane') {
    if (button.dataset.poster === 'bandage' || button.dataset.poster === 'frog' || button.dataset.poster === 'nest') {
      const chapter = button.dataset.poster;
      if (sceneNumber.transitioning) return;
      sceneNumber.transitioning = true;
      poster.classList.add('flow-changing');
      window.setTimeout(() => {
        poster.dataset.poster = chapter;
        poster.setAttribute('aria-label', ({ bandage: '交互艺术海报：绷带与自然', frog: '交互艺术海报：纸青蛙与自然', nest: '交互艺术海报：纸鸟巢与自然' })[chapter]);
        poster.classList.remove('flow-changing');
        poster.classList.add('flow-arriving');
        // Enter a chapter on its first beat: the clean background. The first
        // poster click then advances to its title/content sequence.
        flowStep = 1;
        poster.dataset.step = '1';
        sceneNumber.current = 0;
        pointer = null;
        filteredWind = { x: 0, y: 0 };
        previousWind = { x: 0, y: 0 };
        windAcceleration = { x: 0, y: 0 };
        windLines = [];
        issueCode.textContent = ({ bandage: 'NO. 002 / 2026', frog: 'NO. 003 / 2026', nest: 'NO. 004 / 2026' })[chapter];
        posterNav.querySelectorAll('.poster-nav__button').forEach(item => {
          const selected = item === button;
          item.classList.toggle('is-active', selected);
          item.setAttribute('aria-pressed', String(selected));
        });
        number.textContent = '01';
        name.textContent = 'ORIGIN';
        window.setTimeout(() => {
          poster.classList.remove('flow-arriving');
          sceneNumber.transitioning = false;
        }, 900);
      }, 250);
      return;
    }
    const label = button.title;
    navStatus.textContent = `${label}动态海报尚未接入。`;
    navStatus.classList.add('is-visible');
    window.clearTimeout(navStatusTimer);
    navStatusTimer = window.setTimeout(() => navStatus.classList.remove('is-visible'), 2200);
    return;
  }

  if (sceneNumber.transitioning) return;
  sceneNumber.transitioning = true;
  poster.classList.add('flow-changing');
  window.setTimeout(() => {
    poster.dataset.poster = 'crane';
    poster.setAttribute('aria-label', '交互艺术海报：笑问客从何处来');
    pointer = null;
    filteredWind = { x: 0, y: 0 };
    previousWind = { x: 0, y: 0 };
    windAcceleration = { x: 0, y: 0 };
    windLines = [];
    flowStep = 3;
    poster.dataset.step = '3';
    poster.classList.remove('flow-changing');
    poster.classList.add('flow-arriving');
    sceneNumber.current = 1;
    PHYSICS.groups.forEach(p => {
      p.positionX = p.positionY = p.velocityX = p.velocityY = 0;
      p.rotation = p.angularVelocity = 0;
    });
    posterNav.querySelectorAll('.poster-nav__button').forEach(item => {
      const selected = item === button;
      item.classList.toggle('is-active', selected);
      item.setAttribute('aria-pressed', String(selected));
    });
    number.textContent = '03';
    name.textContent = 'INTRUSION';
    issueCode.textContent = 'NO. 001 / 2026';
    window.setTimeout(() => {
      poster.classList.remove('flow-arriving');
      sceneNumber.transitioning = false;
    }, 1200);
  }, 250);
});


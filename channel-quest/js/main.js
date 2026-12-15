// Channel Quest: screens, progress, sound and the level runner.
import { LEVELS, WORLDS } from './levels.js';
import { el, button, canvasBox, COL, line } from './ui.js';
import * as wave from './t-wave.js';
import * as bits from './t-bits.js';
import * as cons from './t-const.js';
import * as map from './t-map.js';
import * as plot from './t-plot.js';
import * as multi from './t-multi.js';
import * as quiz from './t-quiz.js';
import * as fade from './t-fade.js';
import * as motion from './t-motion.js';
import * as isi from './t-isi.js';
import * as forge from './t-forge.js';
import * as frontier from './t-frontier.js';

const TEMPLATES = { wave, bits, cons, map, plot, multi, quiz, fade, motion, isi, forge, frontier };
const SAVE_KEY = 'channel-quest-v1';
const DEFAULTS = { stars: {}, depth: 'explorer', sound: false, unlockAll: false, predicted: {} };

const state = loadState();
function loadState() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; } catch (e) { return { ...DEFAULTS }; }
}
function saveState() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* storage blocked: play without saving */ }
}

// ---------- sound: a tone for the signal and hiss for the noise ----------
const sound = (() => {
  let ctx = null, tone = null, hiss = null;
  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const osc = ctx.createOscillator();
    osc.frequency.value = 440;
    tone = ctx.createGain(); tone.gain.value = 0;
    osc.connect(tone).connect(ctx.destination); osc.start();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    hiss = ctx.createGain(); hiss.gain.value = 0;
    src.connect(hiss).connect(ctx.destination); src.start();
  }
  return {
    set(frac) {
      if (!state.sound || frac == null) { this.off(); return; }
      init();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      const f = Math.min(1, Math.max(0, frac));
      tone.gain.setTargetAtTime(0.06 * f, ctx.currentTime, 0.05);
      hiss.gain.setTargetAtTime(0.05 * (1 - f), ctx.currentTime, 0.05);
    },
    off() { if (ctx) { tone.gain.setTargetAtTime(0, ctx.currentTime, 0.05); hiss.gain.setTargetAtTime(0, ctx.currentTime, 0.05); } },
  };
})();

// ---------- progress ----------
const levelById = (id) => LEVELS.find((l) => l.id === id);
const playable = (lv) => !!lv && !!lv.t;
function unlocked(lv) {
  if (!playable(lv)) return false;
  if (state.unlockAll || lv.id === 1) return true;
  return (state.stars[lv.id - 1] || 0) >= 1 || (state.stars[lv.id] || 0) >= 1;
}
const worldStars = (w) => LEVELS.filter((l) => l.world === w).reduce((s, l) => s + (state.stars[l.id] || 0), 0);

// ---------- shell ----------
const app = document.getElementById('app');
let cleanup = null;

function shell(...content) {
  if (cleanup) { cleanup(); cleanup = null; }
  sound.off();
  app.replaceChildren(
    el('header', { class: 'top' },
      el('a', { class: 'brand', href: '#/' },
        el('img', { src: '../assets/img/channel-quest-icon.svg', alt: '', width: 36, height: 36 }),
        el('span', { class: 'brand-text' }, el('span', { class: 'brand-name' }, 'Channel Quest'), el('span', { class: 'brand-sub' }, 'a ChannelLab game'))),
      el('nav', { 'aria-label': 'Game' },
        el('a', { href: '#/map' }, 'World map'),
        el('a', { href: '#/settings' }, 'Settings')),
      el('a', { class: 'return', href: '../' },
        el('img', { src: 'img/return.svg', alt: '', width: 20, height: 20 }), 'Return to MIMOPilot')),
    el('main', { id: 'main', class: 'screen' }, ...content),
    el('footer', { class: 'foot' },
      el('div', { class: 'foot-logos' },
        el('a', { href: '../channellab/' }, el('img', { src: '../assets/img/channellab-horizontal-notag-light.svg', alt: 'ChannelLab', width: 170, height: 40 })),
        el('a', { href: '../' }, el('img', { src: '../assets/img/mimopilot-horizontal-notag-light-accessible.svg', alt: 'MIMOPilot', width: 150, height: 44 }))),
      el('p', {}, 'Channel Quest is part of ChannelLab, a MIMOPilot project at Newwave Lab, School of Engineering, Trinity College Dublin.')));
  window.scrollTo(0, 0);
}

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [page, arg] = h.split('/');
  if (page === 'map') return showMap();
  if (page === 'settings') return showSettings();
  if (page === 'level') {
    const lv = levelById(+arg);
    if (lv && unlocked(lv)) return showStory(lv);
    location.hash = '#/map';
    return;
  }
  showTitle();
}
window.addEventListener('hashchange', route);

// ---------- title ----------
function showTitle() {
  const box = el('div', { class: 'title-wave' });
  shell(
    el('section', { class: 'hero' },
      el('p', { class: 'label' }, 'ChannelLab // Game'),
      el('h1', {}, 'Channel Quest'),
      el('p', { class: 'lede' }, 'Get a message from a transmitter to a receiver. Distance, noise, walls, echoes and motion will try to stop you. Each level teaches one thing about the wireless channel, starting from the very first wave.'),
      box,
      el('div', { class: 'btn-row' },
        el('a', { class: 'btn btn-solid', href: '#/map' }, playCount() ? 'Continue' : 'Start playing'),
        el('a', { class: 'btn', href: '#/settings' }, 'Settings'))),
    el('section', { class: 'how' },
      el('h2', {}, 'How each level works'),
      el('ol', { class: 'steps' },
        el('li', {}, el('strong', {}, 'Story. '), 'Someone needs a link that works.'),
        el('li', {}, el('strong', {}, 'Predict. '), 'Make a guess before you touch anything.'),
        el('li', {}, el('strong', {}, 'Play. '), 'Drag, tune and test until the goals turn green.'),
        el('li', {}, el('strong', {}, 'Learn. '), 'Earn up to three stars and read what was going on.'))));
  const c = canvasBox(box, { ratio: 0.16 });
  let t = 0, raf = 0;
  c.draw = () => {
    const { ctx, w, h } = c;
    ctx.clearRect(0, 0, w, h);
    const pts = [];
    for (let x = 0; x <= w; x += 3) {
      const fade = 1 - 0.75 * (x / w);
      pts.push([x, h / 2 + Math.sin(x / 26 - t) * (h * 0.38) * fade * (0.75 + 0.25 * Math.sin(x / 90 + t * 0.4))]);
    }
    line(ctx, pts, { color: COL.teal, width: 3 });
  };
  const tick = () => { t += 0.05; c.redraw(); raf = requestAnimationFrame(tick); };
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) tick();
  cleanup = () => { cancelAnimationFrame(raf); c.destroy(); };
}
const playCount = () => Object.values(state.stars).filter((s) => s > 0).length;

// ---------- world map ----------
function showMap() {
  const total = Object.values(state.stars).reduce((a, b) => a + b, 0);
  const worlds = WORLDS.map((w) => {
    const lvls = LEVELS.filter((l) => l.world === w.id);
    const open = lvls.some(playable);
    return el('section', { class: `world w${w.id}${open ? '' : ' soon'}` },
      el('div', { class: 'world-head' },
        el('p', { class: 'label' }, `World ${w.id} // ${w.concept}`),
        el('h2', {}, w.name),
        el('p', { class: 'world-meta' }, open ? `${worldStars(w.id)} / 30 stars` : 'In development')),
      el('ol', { class: 'tiles' }, lvls.map((lv) => {
        const s = state.stars[lv.id] || 0;
        const ok = unlocked(lv);
        const inner = [el('span', { class: 'n' }, String(lv.id)), el('span', { class: 'name' }, lv.title),
          el('span', { class: 'st', 'aria-label': `${s} of 3 stars` }, '★'.repeat(s) + '☆'.repeat(3 - s))];
        if (lv.boss) inner.push(el('span', { class: 'boss' }, lv.id === 100 ? 'Final' : 'Boss'));
        return el('li', {}, ok
          ? el('a', { class: `tile${s ? ' done' : ''}${lv.boss ? ' is-boss' : ''}`, href: `#/level/${lv.id}` }, inner)
          : el('span', { class: `tile locked${lv.boss ? ' is-boss' : ''}`, title: playable(lv) ? 'Finish the level before this one to unlock it' : 'Coming in a later update' }, inner));
      })));
  });
  shell(el('div', { class: 'map-head' },
    el('h1', {}, 'World map'),
    el('p', {}, `${total} of ${LEVELS.filter(playable).length * 3} stars collected. Finish a level with at least one star to unlock the next.`)), ...worlds,
  el('section', { class: 'coming' },
    el('p', { class: 'label' }, 'Coming soon'),
    el('h2', {}, 'More levels and new worlds are on the way'),
    el('p', {}, 'New levels are coming to every world, and new worlds are coming too. Your stars are kept in this browser, so they will still be here when the new levels arrive.')));
}

// ---------- settings ----------
function showSettings() {
  const form = el('div', { class: 'settings' });
  const row = (title, desc, ctl) => form.append(el('div', { class: 'set-row' }, el('div', {}, el('h3', {}, title), el('p', {}, desc)), ctl));
  const depth = el('div', { class: 'seg' }, ['explorer', 'engineer'].map((d) => {
    const b = el('button', { type: 'button', class: 'seg-btn', 'aria-pressed': String(state.depth === d), text: d === 'explorer' ? 'Explorer' : 'Engineer' });
    b.addEventListener('click', () => { state.depth = d; saveState(); showSettings(); });
    return b;
  }));
  row('Depth', 'Explorer keeps the maths out of the way. Engineer adds dB readouts, formulas on the concept cards and plot details.', depth);
  const snd = el('button', { type: 'button', class: 'btn', 'aria-pressed': String(state.sound), text: state.sound ? 'Sound on' : 'Sound off' });
  snd.addEventListener('click', () => { state.sound = !state.sound; saveState(); showSettings(); });
  row('Sound', 'Hear the channel: a clean tone means a strong signal, hiss means noise is winning.', snd);
  const un = el('button', { type: 'button', class: 'btn', 'aria-pressed': String(state.unlockAll), text: state.unlockAll ? 'All levels open' : 'Open all levels' });
  un.addEventListener('click', () => { state.unlockAll = !state.unlockAll; saveState(); showSettings(); });
  row('Teacher mode', 'Open every level at once, for a class that should jump to a topic.', un);
  let armed = false;
  const reset = el('button', { type: 'button', class: 'btn', text: 'Reset progress' });
  reset.addEventListener('click', () => {
    if (!armed) { armed = true; reset.textContent = 'Click again to erase all stars'; return; }
    state.stars = {}; state.predicted = {}; saveState(); showSettings();
  });
  row('Progress', 'Progress is kept in this browser only. Nothing is sent anywhere.', reset);
  shell(el('h1', {}, 'Settings'), form);
}

// ---------- level flow: story, predict, play, result ----------
function crumbs(lv) {
  const w = WORLDS[lv.world];
  return el('p', { class: 'label' }, `World ${w.id} · ${w.name} // Level ${lv.id}`);
}

function showStory(lv) {
  const next = () => (lv.predict ? showPredict(lv) : showPlay(lv));
  shell(el('section', { class: 'story' }, crumbs(lv),
    el('h1', {}, lv.title + (lv.boss ? ' (boss)' : '')),
    el('p', { class: 'lede' }, lv.story),
    el('p', { class: 'task' }, el('strong', {}, 'Your job: '), lv.task),
    el('div', { class: 'btn-row' }, el('button', { type: 'button', class: 'btn btn-solid', onclick: next }, lv.predict ? 'Make a prediction' : 'Play'),
      el('a', { class: 'btn', href: '#/map' }, 'Back to map'))));
}

function showPredict(lv) {
  const P = lv.predict;
  shell(el('section', { class: 'story' }, crumbs(lv),
    el('h1', {}, 'Predict first'),
    el('p', { class: 'lede' }, P.q),
    el('div', { class: 'options' }, P.options.map((o, i) =>
      el('button', { type: 'button', class: 'opt', onclick: () => { state.predicted[lv.id] = i; saveState(); showPlay(lv); } }, o))),
    el('p', { class: 'muted' }, 'There is no penalty for a wrong guess. You will see the answer at the end.')));
}

function showPlay(lv) {
  const T = TEMPLATES[lv.t];
  const side = el('aside', { class: 'side' });
  const stage = el('section', { class: 'stage' });
  const controls = el('div', { class: 'controls' });
  const readouts = el('dl', { class: 'readouts' });
  const goalsUl = el('ul', { class: 'goals' });
  const starLive = el('span', { class: 'live-stars', 'aria-live': 'polite' }, '☆☆☆');
  const hintBox = el('p', { class: 'hint', hidden: true });
  let hintIdx = 0;
  const goalLis = lv.goals.map((g, i) => {
    const li = el('li', {}, el('span', { class: 'gstar' }, '★'.repeat(i + 1)), el('span', {}, g.text));
    goalsUl.append(li);
    return li;
  });
  const finish = el('button', { type: 'button', class: 'btn btn-solid', disabled: true, text: 'Finish level' });
  const readoutEls = {};
  let stars = 0, metrics = {};
  const api = {
    controls,
    engineer: state.depth === 'engineer',
    seed: lv.id * 7919,
    readout(key, value) {
      if (!readoutEls[key]) { const dd = el('dd'); readouts.append(el('div', {}, el('dt', {}, key), dd)); readoutEls[key] = dd; }
      readoutEls[key].textContent = value;
    },
    update(m) {
      metrics = m;
      stars = 0;
      lv.goals.forEach((g, i) => {
        let ok = false;
        try { ok = !!g.ok(m); } catch (e) { ok = false; }
        goalLis[i].classList.toggle('met', ok);
        if (ok && stars === i) stars = i + 1;
      });
      starLive.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      finish.disabled = !(stars >= 1 && (!lv.timed || m.done));
    },
    sound: (f) => sound.set(f),
  };
  finish.addEventListener('click', () => {
    const prev = state.stars[lv.id] || 0;
    state.stars[lv.id] = Math.max(prev, stars);
    saveState();
    showResult(lv, stars, prev);
  });
  side.append(
    el('div', { class: 'side-head' }, crumbs(lv), el('h1', {}, lv.title), el('p', { class: 'task' }, lv.task)),
    controls,
    readouts,
    el('h2', { class: 'small-h' }, 'Goals ', starLive),
    goalsUl,
    hintBox,
    el('div', { class: 'btn-row' },
      lv.hints && lv.hints.length ? el('button', {
        type: 'button', class: 'btn', onclick: (e) => {
          hintBox.hidden = false;
          hintBox.textContent = lv.hints[Math.min(hintIdx, lv.hints.length - 1)];
          hintIdx++;
          if (hintIdx >= lv.hints.length) e.target.disabled = true;
          else e.target.textContent = 'Another hint';
        },
      }, 'Hint') : null,
      finish,
      el('a', { class: 'btn', href: '#/map' }, 'Leave')));
  shell(el('div', { class: 'play' }, side, stage));
  const inst = T.mount(stage, lv, api);
  cleanup = () => { inst && inst.destroy && inst.destroy(); sound.off(); };
}

function showResult(lv, stars, prev) {
  const P = lv.predict;
  const guess = state.predicted[lv.id];
  const next = LEVELS.find((l) => l.id === lv.id + 1);
  const card = lv.card || {};
  shell(el('section', { class: 'result' }, crumbs(lv),
    el('h1', {}, stars === 3 ? 'Three stars' : stars === 2 ? 'Two stars' : 'Level complete'),
    el('p', { class: 'big-stars', 'aria-label': `${stars} of 3 stars` }, '★'.repeat(stars) + '☆'.repeat(3 - stars)),
    stars < 3 ? el('p', { class: 'muted' }, prev > stars ? `Your best so far is ${prev} stars.` : 'Replay any time to chase the missing stars.') : null,
    P ? el('div', { class: 'reveal' },
      el('h2', {}, 'Your prediction'),
      el('p', {}, guess == null ? 'You skipped the prediction.' : guess === P.a ? `You said "${P.options[guess]}". Correct.` : `You said "${P.options[guess]}". The answer was "${P.options[P.a]}".`),
      el('p', {}, P.why)) : null,
    el('div', { class: 'card' },
      el('p', { class: 'label' }, 'Concept card'),
      el('h2', {}, card.title || lv.title),
      el('p', {}, card.text || ''),
      state.depth === 'engineer' && card.eq ? el('p', { class: 'eq' }, card.eq) : null,
      state.depth !== 'engineer' && card.eq ? el('p', { class: 'muted' }, 'Switch to Engineer depth in Settings to see the formula.') : null),
    lv.id === LEVELS[LEVELS.length - 1].id ? el('section', { class: 'coming' },
      el('p', { class: 'label' }, 'Coming soon'),
      el('h2', {}, 'This is not the end'),
      el('p', {}, 'New levels are coming to every world, and new worlds are coming too. Keep playing Signal Odyssey while you wait: its rounds never run out.')) : null,
    el('div', { class: 'btn-row' },
      next && unlocked(next) ? el('a', { class: 'btn btn-solid', href: `#/level/${next.id}` }, `Next: ${next.title}`) : null,
      el('button', { type: 'button', class: 'btn', onclick: () => showPlay(lv) }, 'Replay'),
      el('a', { class: 'btn', href: '#/map' }, 'World map'))));
}

route();

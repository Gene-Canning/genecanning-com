/**
 * "Pencil to oil": the opening of the home page.
 *
 * A pencil drawing of Gene in the snow hatches in, then a brush paints it into colour
 * with a few slanting strokes. The page scrolls on as usual.
 *
 * Markup: _includes/opening.njk. Styles: assets/opening.css.
 *
 * Positions are in stage widths, so x runs 0 to 1 and y runs 0 to PICTURE_RATIO.
 * Times are milliseconds since the drawing was ready.
 */

import { reducedMotion } from './motion-utils.js';

const SEEN_KEY = 'gc-opening-seen-winter';

const PICTURE_RATIO = .5; // height over width
const HATCH = { scale: .6, firstRow: .036, rows: 13 }; // `scale` sizes the pencil patches

/* Canvas and texture sizes, in device pixels. */
const CANVAS_MIN = 300;
const CANVAS_MAX = 1600;
const SMALL_TEXTURE_UP_TO = 1000;
/* Phones show only half of the picture, so they get the small set and a smaller canvas. */
const PHONE = '(max-width: 700px)';
const PHONE_CANVAS_MAX = 1100;
/* The stroke textures hold three strokes stacked, and are 1800 wide at full size. */
const TEXTURE_STROKES = 3;
/* One texture covers this many stroke widths when laid at its natural scale. */
const TEXTURE_LENGTH = 1800 / 460;

/* The opening's timeline. */
const HATCH_DELAY = 100;
const HATCH_TIME = 1600;
const DRAWING_FILL_START = 1600;
const DRAWING_FILL_END = 1950;
const SKIP_FADE = 200;
const REPEAT_START = 3300; // where the clock starts on a repeat visit

/* The brush picture as it is laid out in the page, in pixels. */
const BRUSH_UNIT = 80; // height of the bristles
const BRUSH_TIP = 14; // the bristle tips, from the left edge
const BRUSH_MIDDLE = 50; // the middle of the brush, from the top
const BRUSH_LENGTH = 976;
const BRISTLE_LENGTH = 122; // from the left edge to the metal
const BRISTLE_ROOM = 24; // spare height on the bristles' canvas, for bending

/* The brush is held, so the handle comes up off the picture towards the viewer. */
const PITCH = .36; // radians
const PITCH_LIFTED = .2; // more, while it is off the picture
const EYE = 1.7; // the viewer's distance, in brush lengths
const LIGHT = { x: .3, y: .62 }; // how far a shadow falls, for each unit of height

/* The sweeps: slanting strokes, up to the right and back down, as one movement of
   the arm, from the top left corner to the bottom right. Lengths are in stage widths and
   times in milliseconds. `skew` makes a stroke start gently (below 0) or tail off (above 0).
   The brush is narrower than the band it leaves, because the wet paint spreads behind it
   until the bands meet. */
const SLANT = .52; // radians, about 30 degrees
const SLANT_COS = Math.cos(SLANT);
const SLANT_SIN = Math.sin(SLANT);
const ARM_IN = 1350; // on the opening's clock
const ARRIVE_TIME = 620;
const LEAVE_TIME = 560;
const NARROW_PACE = .6; // faster where less of the picture shows, or the brush would look slow
const SCROLL_PACE = 2.2; // and faster again once the visitor scrolls, to finish in time
const STROKE_SKEWS = [-.1, .12, -.12, -.24];
const strokeTime = (length) => 230 + 570 * length;
const turnTime = (distance) => 170 + 560 * distance;
const ARM_BOW = .028; // the elbow is the pivot, so every stroke is an arc
const SPREAD_TIME = 480;
const SEEP_SPEED = 1100; // milliseconds a width, for paint creeping past the ends of a stroke
const SWEEP_PAST = .008; // how far the brush runs over the edge of the picture
const PAINT_PAST = .02; // and the paint
const SWEEP_BRUSH = .052; // height of the bristles
const SWEEP_LAID = .045; // paint as it leaves the brush, a little less than the bristles
const SWEEP_SPREAD = 1.4; // of a band, once the paint has spread and overlaps the next one
const SWEEP_FINISH = .45; // seconds, any last speck fades in

/* Inside a stroke the paint is solid: a plain core under the bristle marks. */
const CORE_WIDTH = .8;

/* Wet paint shines, then dries. Seconds. */
const DRY_TIME = .3;
const DRY_CLEAR_AFTER = 1600; // milliseconds

/* Without its images the brush can't paint, so the picture comes into colour as the page
   scrolls instead, in view heights. */
const SCROLL_FILL_START = .03;
const SCROLL_FILL_END = .35;

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
const span = (p, a, b) => clamp((p - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
const isLoaded = (img) => Boolean(img) && img.complete && img.naturalWidth > 0;

/* A seeded generator, so the hatching looks the same on every visit. */
function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/* Unpacked in the background, ready to draw: unpacking at the first stroke would stop the brush. */
async function loadPicture(src) {
  try {
    const response = await fetch(src);
    if (!response.ok) throw new Error(response.status);
    return await createImageBitmap(await response.blob());
  } catch {
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  }
}

/** True on a repeat visit in this tab's session, unless the visitor reloaded to watch again. */
function seenThisSession() {
  try {
    const seen = sessionStorage.getItem(SEEN_KEY) !== null;
    sessionStorage.setItem(SEEN_KEY, '1');
    const [navigation] = performance.getEntriesByType('navigation');
    return seen && navigation?.type !== 'reload';
  } catch {
    // Storage can be blocked; just play the intro.
    return false;
  }
}

/* ---- The pencil drawing, hatched in with short diagonal lines. ---- */

function createHatching(canvas, context, random, { scale, firstRow, rows }) {
  const hairs = Array.from({ length: 18 }, (_, i) => ({
    offset: ((i + random()) / 18 - .5) * .075 * scale,
    start: random() * .18,
    end: random() * .25,
  }));

  // Patches in a zigzag, row by row, the way a hand would shade.
  const columns = Math.round(12 / scale);
  const patches = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const k = row % 2 ? columns - column : column;
      patches.push([
        k / columns * .9 - .02 + random() * .02,
        firstRow + row * .07 * scale + random() * .02 * scale,
      ]);
    }
  }

  let drawn = 0;

  function drawTo(count) {
    const width = canvas.width;
    const dx = Math.cos(-.95);
    const dy = Math.sin(-.95);
    context.lineCap = 'round';
    context.lineWidth = .0105 * scale * width;
    context.beginPath();
    for (; drawn < count; drawn++) {
      const [x, y] = patches[drawn];
      for (const hair of hairs) {
        const a = (hair.start - .5) * .19 * scale;
        const b = (.5 - hair.end) * .19 * scale;
        context.moveTo((x + dx * a - dy * hair.offset) * width, (y + dy * a + dx * hair.offset) * width);
        context.lineTo((x + dx * b - dy * hair.offset) * width, (y + dy * b + dx * hair.offset) * width);
      }
    }
    context.stroke();
  }

  // Resizing a canvas clears it, so draw the same patches again.
  function redraw() {
    const count = drawn;
    drawn = 0;
    drawTo(count);
  }

  return {
    total: patches.length,
    get drawn() { return drawn; },
    drawTo,
    redraw,
  };
}

/* ---- The path of the brush. ---- */

/* Where to read the texture, `n` textures' length along a stroke.
   It keeps its start, then dips to and fro through the middle, never stretched. */
function textureAt(n) {
  if (n < .5) return n;
  const phase = (n - .5) % .4;
  return .5 - (phase < .2 ? phase : .4 - phase);
}

/* Sweeps are planned on slanted axes: `s` runs up to the right, `n` down to the right. */
const slantToPicture = (s, n) => ({
  x: s * SLANT_COS + n * SLANT_SIN,
  y: n * SLANT_COS - s * SLANT_SIN,
});

/* The arc of the arm: how far down the slant a sweep's middle lies, at a place along it. */
function sweepMiddle(sweep, s) {
  const x = clamp((s - sweep.low) / (sweep.high - sweep.low), -.1, 1.1);
  return sweep.n + ARM_BOW * Math.min(1, sweep.length / .8) * ((x * 2 - 1.1) ** 2 - .4)
    + .004 * Math.sin(s * 8 + sweep.index * 2.2);
}

/* How far along a sweep the brush is, for a share of its time, and the other way round. */
function strokeProgress(time, skew) {
  const v = clamp(time);
  const u = v + skew * v * (1 - v);
  return lerp(u, ease(u), .48);
}
const strokeTimes = STROKE_SKEWS.map((skew) => Array.from({ length: 201 }, (_, i) => {
  let low = 0;
  let high = 1;
  for (let step = 0; step < 20; step++) {
    const middle = (low + high) / 2;
    if (strokeProgress(middle, skew) < i / 200) low = middle;
    else high = middle;
  }
  return high;
}));

/* A smooth path between two points, leaving and arriving at the given speeds. */
function curve(p0, v0, p1, v1, time, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p0 + (t3 - 2 * t2 + t) * time * v0
    + (3 * t2 - 2 * t3) * p1 + (t3 - t2) * time * v1;
}

/* A weight on a spring, for the give in a wrist and in bristles. Small steps keep it steady. */
function createSpring(value, frequency, damping) {
  const stiffness = (2 * Math.PI * frequency) ** 2;
  const drag = 4 * Math.PI * frequency * damping;
  let speed = 0;
  return {
    set(next) {
      value = next;
      speed = 0;
    },
    follow(target, dt) {
      const steps = Math.max(1, Math.ceil(dt / .006));
      for (let i = 0; i < steps; i++) {
        speed += ((target - value) * stiffness - speed * drag) * dt / steps;
        value += speed * dt / steps;
      }
      return value;
    },
  };
}

/* ---- The paint: a mask of where it has been laid, and the shine while wet. ---- */

function createOil(mask, maskContext, relief, reliefContext, textures) {
  let dirty = true;
  let fresh = false; // paint laid since the last frame
  let wetSince = 0; // 0 when there is no shine left

  /**
   * Lay a sweep in thin slices across the slant. `heightAt` gives the height of the paint
   * at a place along it, or 0 to leave that place alone; `wetAt` says if it was laid just now.
   */
  function laySweep(sweep, heightAt, wetAt) {
    const width = mask.width;
    const textureWidth = textures.mask.width;
    const rowHeight = textures.mask.height / TEXTURE_STROKES;
    const row = (sweep.index % TEXTURE_STROKES) * rowHeight;
    const textureLength = TEXTURE_LENGTH * sweep.band;
    const sw = Math.max(1, 2 / width / textureLength * textureWidth);
    const first = Math.floor(sweep.paintLow * width / 2);
    const last = Math.ceil(sweep.paintHigh * width / 2);
    let laid = false;

    for (const context of [maskContext, reliefContext]) {
      context.setTransform(SLANT_COS, -SLANT_SIN, SLANT_SIN, SLANT_COS, 0, 0);
    }
    for (let slice = first; slice < last; slice++) {
      const s = slice * 2 / width;
      const height = heightAt(s) * width;
      if (!height) continue;
      const u = textureAt(.12 + (s - sweep.paintLow) / textureLength);
      const n = sweepMiddle(sweep, s) * width - height / 2;
      // Slices overlap a little, or their soft edges would show as lines.
      maskContext.drawImage(textures.mask, u * textureWidth, row, sw, rowHeight, slice * 2, n, 3.5, height);
      maskContext.fillRect(slice * 2, n + height * (1 - CORE_WIDTH) / 2, 3.5, height * CORE_WIDTH);
      if (wetAt(s)) {
        reliefContext.drawImage(textures.relief, u * textureWidth, row, sw, rowHeight, slice * 2, n, 2.5, height);
        fresh = true;
      }
      laid = true;
    }
    for (const context of [maskContext, reliefContext]) context.setTransform(1, 0, 0, 1, 0, 0);
    if (laid) dirty = true;
  }

  /** Fade the shine a little each frame, leaving the clean picture. */
  function dry(now, dt) {
    if (fresh) {
      wetSince = now;
      fresh = false;
    }
    if (!wetSince) return;
    if (now - wetSince > DRY_CLEAR_AFTER) {
      // 8-bit alpha never fades all the way to zero by itself.
      reliefContext.clearRect(0, 0, relief.width, relief.height);
      wetSince = 0;
    } else {
      reliefContext.globalCompositeOperation = 'destination-out';
      reliefContext.globalAlpha = Math.max(.05, 1 - Math.exp(-dt / DRY_TIME));
      reliefContext.fillRect(0, 0, relief.width, relief.height);
      reliefContext.globalAlpha = 1;
      reliefContext.globalCompositeOperation = 'source-over';
    }
    dirty = true;
  }

  function clear() {
    maskContext.clearRect(0, 0, mask.width, mask.height);
    reliefContext.clearRect(0, 0, relief.width, relief.height);
    dirty = true;
  }

  return {
    laySweep,
    dry,
    clear,
    get dirty() { return dirty; },
    set dirty(value) { dirty = value; },
  };
}

/* Show a picture through a mask, then fade the whole picture in by `fill`. */
function paintThroughMask(context, img, mask, fill, relief) {
  const { width, height } = context.canvas;
  context.globalAlpha = 1;
  context.globalCompositeOperation = 'source-over';
  context.clearRect(0, 0, width, height);
  if (fill < 1) {
    context.drawImage(mask, 0, 0);
    context.globalCompositeOperation = 'source-in';
    context.drawImage(img, 0, 0, width, height);
    if (relief) {
      context.globalCompositeOperation = 'source-atop';
      context.globalAlpha = .6;
      context.drawImage(relief, 0, 0);
      context.globalAlpha = 1;
    }
    context.globalCompositeOperation = 'source-over';
  }
  if (fill > 0) {
    context.globalAlpha = fill;
    context.drawImage(img, 0, 0, width, height);
  }
}

export function initOpening() {
  const root = document.querySelector('[data-opening]');
  if (!root || root.dataset.gcBound) return;

  const find = (name) => root.querySelector(`[data-${name}]`);
  const view = find('view');
  const stage = find('stage');
  const brush = find('brush');
  const brushImg = find('brush-img');
  const brushShadow = find('brush-shadow');
  const bristles = find('bristles');
  const bristlesContext = bristles.getContext('2d');
  const still = find('still');

  const pencilCanvas = find('pencil');
  const oilCanvas = find('oil');
  const pencilMask = document.createElement('canvas');
  const oilMask = document.createElement('canvas');
  const oilRelief = document.createElement('canvas');
  const canvases = [pencilCanvas, pencilMask, oilCanvas, oilMask, oilRelief];
  const contexts = canvases.map((canvas) => canvas.getContext('2d'));
  if (contexts.some((context) => !context)) return;
  const [pencilContext, pencilMaskContext, oilContext, oilMaskContext, oilReliefContext] = contexts;

  root.dataset.gcBound = '1';
  root.classList.add('is-live');

  const seen = seenThisSession();

  /* ---- Images. Small stages get the small set. ---- */

  const small = window.matchMedia(PHONE).matches
    || stage.offsetWidth * Math.min(window.devicePixelRatio || 1, 2) <= SMALL_TEXTURE_UP_TO;
  const sourceFor = (name) => root.dataset[small ? `${name}SrcSmall` : `${name}Src`];
  const textures = { oil: null, mask: null, relief: null };
  const load = (name) => loadPicture(sourceFor(name))
    .then((picture) => { textures[name] = picture; })
    .catch(() => {}); // the pencil drawing stays
  load('oil');

  // Brush and stroke textures are only for motion, so reduced motion never downloads them.
  let motionLoading = false;
  function loadMotionImages() {
    motionLoading = true;
    load('mask');
    load('relief');
    brushImg.src = sourceFor('brush');
    brushShadow.firstElementChild.src = root.dataset.shadowSrc;
    brushImg.decode().catch(() => {});
  }
  if (!reducedMotion()) loadMotionImages();

  /* ---- Drawing and paint. ---- */

  const random = createRandom(7);
  const hatching = createHatching(pencilMask, pencilMaskContext, random, HATCH);
  const oil = createOil(oilMask, oilMaskContext, oilRelief, oilReliefContext, textures);

  let penFill = 0; // how much of the finished drawing has faded in
  let penDirty = true;
  let oilFill = 0; // how much of the finished picture has faded in

  function resizeCanvases() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(clamp(stage.offsetWidth * ratio, CANVAS_MIN, small ? PHONE_CANVAS_MAX : CANVAS_MAX) / 2) * 2;
    const height = Math.round(width * PICTURE_RATIO);
    if (oilMask.width === width && oilMask.height === height) return false;
    for (const canvas of canvases) {
      canvas.width = width;
      canvas.height = height;
    }
    penDirty = true;
    oil.dirty = true;
    return true;
  }

  /* ---- The brush paints the whole picture in a few sweeps. ---- */

  let sweepClock = 0; // milliseconds of sweeping so far; it waits for the images
  let sweepKey = '';
  let sweeps = [];
  let sweepEnd = 0;

  /** Plan the strokes for the part of the picture that shows. */
  function fitSweeps(left, right, stageBox) {
    // The welcome letter may cover a corner, which then needs no paint.
    const letter = root.nextElementSibling?.querySelector('.gc-letter')?.getBoundingClientRect();
    const letterLeft = letter ? (letter.left - stageBox.left) / stageBox.width : 1;
    const letterTop = letter ? (letter.top - stageBox.top) / stageBox.width : 1;
    const points = [];
    for (let i = 0; i <= 60; i++) {
      for (let j = 0; j <= 30; j++) {
        const x = lerp(left, right, i / 60);
        const y = PICTURE_RATIO * j / 30;
        points.push({
          s: x * SLANT_COS - y * SLANT_SIN,
          n: x * SLANT_SIN + y * SLANT_COS,
          hidden: x > letterLeft + .02 && y > letterTop + .02,
        });
      }
    }
    const shown = points.filter((point) => !point.hidden).map((point) => point.n);
    const top = Math.min(...shown);
    const band = (Math.max(...shown) - top) / STROKE_SKEWS.length;

    sweepEnd = 0;
    sweeps = Array.from({ length: STROKE_SKEWS.length }, (_, index) => {
      const n = top + band * (index + .5);
      const within = (reach) => points.filter((point) => Math.abs(point.n - n) <= reach).map((point) => point.s);
      const centre = within(.012);
      const all = within(band * .6);
      const sweep = {
        index,
        n,
        band,
        low: Math.min(...centre) - SWEEP_PAST,
        high: Math.max(...centre) + SWEEP_PAST,
        paintLow: Math.min(...all) - PAINT_PAST,
        paintHigh: Math.max(...all) + PAINT_PAST,
        up: index % 2 === 0,
      };
      sweep.length = sweep.high - sweep.low;
      sweep.time = strokeTime(sweep.length);
      return sweep;
    });
    sweeps.forEach((sweep, i) => {
      const next = sweeps[i + 1];
      sweep.begin = sweepEnd;
      if (next) {
        const a = pointOnSweep(sweep, sweep.time);
        const b = pointOnSweep(next, 0);
        sweep.gap = turnTime(Math.hypot(a.x - b.x, a.y - b.y));
      } else sweep.gap = 0;
      sweepEnd += sweep.time + sweep.gap;
    });
  }

  /** Lay the paint for the sweeps on to `until`. */
  function sweepTo(until, relay) {
    for (const sweep of sweeps) {
      const { index: i, begin, time, band } = sweep;
      if (until <= begin) continue;
      // When the brush passes a place along the stroke. Paint creeps on past the two ends.
      const passed = (s) => {
        const share = (s - sweep.low) / sweep.length;
        const beyond = Math.max(0, -share, share - 1) * sweep.length * SEEP_SPEED;
        const along = clamp(sweep.up ? share : 1 - share);
        return begin + strokeTimes[i][Math.round(along * 200)] * time + beyond;
      };
      if (!relay && sweepClock - passed(sweep.up ? sweep.paintHigh : sweep.paintLow) > SPREAD_TIME) continue;
      oil.laySweep(sweep, (s) => {
        const at = passed(s);
        const age = until - at;
        // Not reached yet, or already finished.
        if (age <= 0 || (!relay && sweepClock - at > SPREAD_TIME)) return 0;
        // Wet paint seeps out faster in some places than in others.
        const seep = 1.6 + .32 * Math.sin(s * 47 + i * 5) + .2 * Math.sin(s * 113 + i) + .1 * Math.sin(s * 271);
        const grown = 1 - (1 - clamp(age * seep / SPREAD_TIME)) ** 3;
        const uneven = 1 + .05 * Math.sin(s * 23 + i * 2) + .03 * Math.sin(s * 61 + i);
        return lerp(SWEEP_LAID, band * SWEEP_SPREAD * uneven, grown);
      }, (s) => !relay && sweepClock <= passed(s));
    }
    sweepClock = until;
  }

  /** Where the tip is on a stroke, `time` milliseconds into it. */
  function pointOnSweep(sweep, time) {
    const share = strokeProgress(time / sweep.time, STROKE_SKEWS[sweep.index]);
    const s = sweep.up ? lerp(sweep.low, sweep.high, share) : lerp(sweep.high, sweep.low, share);
    return slantToPicture(s, sweepMiddle(sweep, s));
  }

  /** The tip's place and speed as a stroke begins (`end` 0) or ends (`end` 1). */
  function edgeOfSweep(sweep, end) {
    const at = pointOnSweep(sweep, end * sweep.time);
    const near = pointOnSweep(sweep, end ? sweep.time - 8 : 8);
    const sign = end ? 1 : -1;
    return { ...at, vx: sign * (at.x - near.x) / 8, vy: sign * (at.y - near.y) / 8 };
  }

  /** One unbroken movement: in from below, the strokes with a loop between, and away. */
  function armAt(clock) {
    const between = (a, b, time, t) => ({
      x: curve(a.x, a.vx, b.x, b.vx, time, t),
      y: curve(a.y, a.vy, b.y, b.vy, time, t),
    });
    if (clock < 0) {
      const t = clamp(1 + clock / ARRIVE_TIME);
      const first = edgeOfSweep(sweeps[0], 0);
      const rest = { x: first.x + .3, y: first.y + PICTURE_RATIO * 1.25, vx: -.0002, vy: -.0009 };
      return { ...between(rest, first, ARRIVE_TIME, t), lift: 1 - ease(clamp(t * 1.04)), op: clamp(t * 5) };
    }
    for (const sweep of sweeps) {
      const { time, gap } = sweep;
      const into = clock - sweep.begin;
      if (into <= time) return { ...pointOnSweep(sweep, into), lift: 0, op: 1 };
      if (into < time + gap) {
        const t = (into - time) / gap;
        const point = between(edgeOfSweep(sweep, 1), edgeOfSweep(sweeps[sweep.index + 1], 0), gap, t);
        return { ...point, lift: .55 * Math.sin(t * Math.PI) ** 2, op: 1 };
      }
    }
    // Follow through, then drop the arm.
    const t = clamp((clock - sweepEnd) / LEAVE_TIME);
    const end = edgeOfSweep(sweeps[sweeps.length - 1], 1);
    const gone = { x: end.x + .06, y: end.y + PICTURE_RATIO * 1.1, vx: .0003, vy: .0014 };
    return { ...between(end, gone, LEAVE_TIME, t), lift: ease(clamp(t * 1.5)), op: 1 - clamp((t - .6) / .4) };
  }

  const wrist = createSpring(.7, 2.3, .62);
  let armClock = -ARRIVE_TIME;
  let pace = 0; // how fast the arm's clock runs; 0 until it starts

  /** One frame of the sweeps. Returns where the brush should be. */
  function playSweeps(armReady, dt, ready, finished, hurried, viewBox, stageBox) {
    // A repeat visit, reduced motion, or the visitor has scrolled past it: the finished picture, at once.
    if (finished && oilFill < 1) {
      oilFill = 1;
      oil.dirty = true;
    }
    if (!ready || oilFill >= 1) return { op: 0 };

    const left = clamp((viewBox.left - stageBox.left) / stageBox.width);
    const right = clamp((viewBox.right - stageBox.left) / stageBox.width);
    const key = [oilMask.width, left, right].map((v) => v.toFixed(3)).join();
    const relay = key !== sweepKey;
    if (relay) {
      sweepKey = key;
      fitSweeps(left, right, stageBox);
      oil.clear();
    }
    if (armReady) {
      const wanted = (1 + NARROW_PACE * (1 - (right - left))) * (hurried ? SCROLL_PACE : 1);
      pace = pace ? lerp(pace, wanted, 1 - Math.exp(-dt * 7)) : wanted;
      armClock += dt * 1000 * pace;
    }
    sweepTo(Math.max(0, armClock), relay);
    if (sweepClock > sweepEnd + SPREAD_TIME) {
      oilFill = Math.min(1, oilFill + dt / SWEEP_FINISH);
      oil.dirty = true;
    }
    if (!armReady || armClock >= sweepEnd + LEAVE_TIME) return { op: 0 };

    // The wrist leads: it turns towards the next move a moment before the tip gets there.
    // Pulling right, the handle leans over ahead; pushing back left, it stands up.
    const point = armAt(armClock);
    const soon = armAt(armClock + 90);
    const later = armAt(armClock + 106);
    const pull = clamp((later.x - soon.x) / 16 * 1000 / 1.35, -1.2, 1.2);
    const lean = .6 - .19 * pull + .16 * (point.x - .5) + .05 * point.lift
      + .012 * Math.sin(armClock / 97) + .016 * Math.sin(armClock / 231);
    return { ...point, a: wrist.follow(lean, dt) };
  }

  /* ---- The brush itself: held at a slant, with bristles that give. ---- */

  const pose = { x: 1.5, y: PICTURE_RATIO * .7, a: .3, lift: 1, op: 0 };

  const bend = createSpring(0, 5, .42);
  const splay = createSpring(0, 6, .7);
  const lastTip = { x: 0, y: 0, shown: false };

  /** Draw the bristles in thin columns, each pushed a little further aside than the last. */
  function drawBristles(aside, spread) {
    if (!isLoaded(brushImg)) return;
    const ratio = bristles.width / BRISTLE_LENGTH;
    const middle = (BRUSH_MIDDLE + BRISTLE_ROOM) * ratio;
    const source = brushImg.naturalWidth / brushImg.width;
    const height = brushImg.naturalHeight;
    bristlesContext.clearRect(0, 0, bristles.width, bristles.height);
    for (let column = 0; column < bristles.width; column++) {
      const out = 1 - column / bristles.width; // 0 at the metal, 1 at the tips
      const tall = BRUSH_MIDDLE * 2 * ratio * (1 + spread * out);
      const y = middle - tall / 2 + aside * ratio * out ** 1.9;
      // Pressed bristles curl under, so they look a little shorter.
      const from = Math.max(0, column / ratio - spread * 40 * out * out);
      bristlesContext.drawImage(brushImg, from * source, 0, source / ratio, height, column, y, 1, tall);
    }
  }

  function drawBrush(stageBox, dt) {
    const shown = pose.op > .01;
    for (const element of [brush, brushShadow]) {
      element.style.opacity = pose.op;
      element.style.visibility = shown ? 'visible' : 'hidden';
    }
    if (!shown) {
      lastTip.shown = false;
      return;
    }

    const width = stageBox.width;
    const scale = SWEEP_BRUSH * width / BRUSH_UNIT;
    const cos = Math.cos(pose.a);
    const sin = Math.sin(pose.a);

    // The bristles drag behind the way the brush moves, and spread when it is pushed.
    const vx = lastTip.shown && dt ? (pose.x - lastTip.x) / dt : 0;
    const vy = lastTip.shown && dt ? (pose.y - lastTip.y) / dt : 0;
    lastTip.x = pose.x;
    lastTip.y = pose.y;
    lastTip.shown = true;
    const touch = 1 - clamp(pose.lift * 2.2);
    const sideways = clamp(vx * sin - vy * cos, -1.6, 1.6);
    const pushed = clamp(-(vx * cos + vy * sin), -1.6, 1.6);
    drawBristles(
      bend.follow(sideways * 30 * touch, dt),
      splay.follow(touch * (.1 + .09 * pushed), dt),
    );

    // The tip touches the picture; the handle rises from it towards the viewer.
    const box = brush.parentElement.getBoundingClientRect();
    const x = stageBox.left - box.left + pose.x * width - 14 * scale * cos;
    const y = stageBox.top - box.top + pose.y * width - 14 * scale * sin;
    const pitch = PITCH + PITCH_LIFTED * pose.lift + .25 * (pose.a - .56);
    const eye = EYE * BRUSH_LENGTH * scale;
    brush.style.transform = `translate(${x - BRUSH_TIP}px,${y - BRUSH_MIDDLE}px) perspective(${eye}px)`
      + ` rotateZ(${pose.a}rad) rotateY(${-pitch}rad) rotateX(${(pose.a - .56) * .8}rad) scale(${scale * (1 + pose.lift * .12)})`;

    // Its shadow lies flat on the picture: joined at the bristles, falling away under the hand.
    const flat = Math.cos(pitch);
    const rise = Math.sin(pitch);
    const sx = cos * flat + rise * LIGHT.x;
    const sy = sin * flat + rise * LIGHT.y;
    const drop = pose.lift * 60 * scale;
    brushShadow.style.transform = `translate(${x + drop * LIGHT.x - BRUSH_TIP}px,${y + drop * LIGHT.y + 3 * scale - BRUSH_MIDDLE}px)`
      + ` rotate(${Math.atan2(sy, sx)}rad) scale(${scale * Math.hypot(sx, sy)},${scale})`;
    brushShadow.style.opacity = pose.op * (1 - .45 * pose.lift);
  }

  /* ---- Input. ---- */

  let start = 0; // when the drawing was ready
  let skip = 0; // when the visitor first did something
  let passed = false; // scrolled out of sight, so there is no point in painting on

  // Any input finishes the drawing at once.
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown', 'scroll']) {
    window.addEventListener(type, () => {
      if (start && !skip) skip = performance.now();
    }, { passive: true });
  }

  /* ---- One frame. ---- */

  let last = 0;
  let frameId = 0;

  function tick(now) {
    frameId = requestAnimationFrame(tick);
    const dt = last ? Math.min(.05, (now - last) / 1000) : .016;
    last = now;

    const calm = reducedMotion();
    // The visitor can switch reduced motion off while the page is open.
    if (!calm && !motionLoading) loadMotionImages();
    const texturesReady = textures.mask && textures.relief && textures.oil && isLoaded(brushImg);

    // A repeat visit starts the clock after the intro has finished, picture painted.
    if (isLoaded(still) && !start) {
      start = seen ? now - REPEAT_START : now;
    }

    if (resizeCanvases()) hatching.redraw();
    const viewBox = view.getBoundingClientRect();
    const stageBox = stage.getBoundingClientRect();
    const t = start ? now - start : 0;
    const scrolled = window.scrollY / Math.max(1, view.clientHeight);

    // 0 to 1.9 s: the drawing.
    if (start && penFill < 1) {
      const progress = calm ? 1 : clamp((t - HATCH_DELAY) / HATCH_TIME);
      const count = Math.floor(ease(progress) * hatching.total);
      if (count > hatching.drawn) {
        hatching.drawTo(count);
        penDirty = true;
      }
      const skipped = skip ? clamp((now - skip) / SKIP_FADE) : 0;
      const fill = calm ? 1 : Math.max(span(t, DRAWING_FILL_START, DRAWING_FILL_END), skipped);
      if (fill !== penFill) {
        penFill = fill;
        penDirty = true;
      }
    }

    // Scrolling never takes over from the brush: it only makes the arm quicker.
    const armReady = start > 0 && (t > ARM_IN || skip > 0);
    Object.assign(pose, playSweeps(armReady, dt, Boolean(start && texturesReady), calm || seen || passed,
      window.scrollY > 12, viewBox, stageBox));
    drawBrush(stageBox, dt);

    const scrollFill = texturesReady ? 0 : span(scrolled, SCROLL_FILL_START, SCROLL_FILL_END);
    if (scrollFill > oilFill) {
      oilFill = scrollFill;
      oil.dirty = true;
    }

    oil.dry(now, dt);
    if (penDirty && isLoaded(still)) {
      penDirty = false;
      paintThroughMask(pencilContext, still, pencilMask, penFill);
    }
    if (oil.dirty && textures.oil) {
      oil.dirty = false;
      paintThroughMask(oilContext, textures.oil, oilMask, oilFill, oilRelief);
    }
  }

  /* ---- Run only while the opening can be seen. ---- */

  let onScreen = true;

  function sync() {
    const run = onScreen && !document.hidden;
    if (run && !frameId) {
      last = 0; // so the time away is not counted as one long frame
      frameId = requestAnimationFrame(tick);
    } else if (!run && frameId) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      if (!onScreen && start) passed = true;
      sync();
    }).observe(root);
  }
  document.addEventListener('visibilitychange', sync);
  sync();
}

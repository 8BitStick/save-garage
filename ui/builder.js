// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// The Map builder (an ES module, loaded by app.js when the tab opens): a studio over the whole window, laid out as the
// Car Editor Studio is (its .st styles, ui/mm-studio.css; what is the builder's own is in redesign/builder.css): what
// can be placed on the left, the 3D view (builder3d.js) in the middle, the selection, the whole build, the start and
// the build code on the right. The tab itself only shows a card that opens it.
//
// createBuilder(o): o.read (placed.py's read()), o.draft (the draft's {items, start} or null), o.position (where the save
// loads in now), o.onChange(edit or null, summary), o.onClose(), o.title (the save's name), o.assets() (a promise of
// {base, garage, configs} or null, builder-models.js), o.carPic(model) (a car's picture as HTML), o.esc, o.ic, o.nf.
// An item here: {id, k, p: [x, y, z], r: [tilt, lean, heading], f: fixed in place, g: piece}. The save's own form
// leaves the id out.

const RAD = Math.PI / 180;
const r2 = v => Math.round(v * 100) / 100 + 0, r3 = v => Math.round(v * 1000) / 1000 + 0;
const wrap = a => { const v = ((a + 180) % 360 + 360) % 360 - 180; return Math.abs(v) < 1e-9 ? 0 : v; };
export const CODE = 'SGMB1-';

// the game's rotation (round y, then x, then z), as rows
export function matrix([x, y, z]) {
  const cx = Math.cos(x * RAD), sx = Math.sin(x * RAD), cy = Math.cos(y * RAD), sy = Math.sin(y * RAD), cz = Math.cos(z * RAD), sz = Math.sin(z * RAD);
  return [[cz * cy - sz * sx * sy, -sz * cx, cz * sy + sz * sx * cy], [sz * cy + cz * sx * sy, cz * cx, sz * sy - cz * sx * cy], [-cx * sy, sx, cx * cy]];
}
export const moved = (p, r, v) => matrix(r).map((m, i) => p[i] + m[0] * v[0] + m[1] * v[1] + m[2] * v[2]);

// ------------------------------------------------------------------------------------------------- the ready pieces
// Each gives items round 0, 0 with the ground at 0, heading north. Container sizes in metres.
const LONG = {k: 'container_long', w: 2.64, l: 12.2, h: 2.82}, SHORT = {k: 'container_short', w: 2.64, l: 6.86, h: 2.82};
// a container whose top's middle is at p, turned by r
const topAt = (c, p, r) => ({k: c.k, p: moved(p, r, [0, 0, -c.h]), r, f: true});
// short containers lying across the track, their tops the inside of a circle of radius R, from angle a0 to a1
function curve(R, a0, a1, y, z, shift) {
  const n = Math.max(1, Math.round((a1 - a0) * RAD * R / SHORT.w)), out = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * (i + 0.5) / n, s = Math.sin(a * RAD), c = Math.cos(a * RAD);
    out.push(topAt(SHORT, [shift * (n > 1 ? i / (n - 1) : 0), y + R * s, z + R - R * c], [0, wrap(-a), 90]));
  }
  return out;
}
export const PIECES = {
  ramp: {name: 'Ramp', note: 'Containers end to end, sloping up. It starts level with the ground.', fields: [['long', 'Containers long', 1, 4, 2], ['wide', 'Containers wide', 1, 4, 2], ['angle', 'Slope in degrees', 3, 45, 15]],
    make({long, wide, angle}) {
      const out = [], c = Math.cos(angle * RAD), s = Math.sin(angle * RAD);
      for (let i = 0; i < long; i++) for (let j = 0; j < wide; j++) {
        const d = (i + 0.5) * LONG.l;
        out.push(topAt(LONG, [(j - (wide - 1) / 2) * LONG.w, d * c, d * s + 0.03], [angle, 0, 0]));
      }
      return out;
    }},
  deck: {name: 'Deck', note: 'A flat platform of long containers. Raise it as high as you like.', fields: [['across', 'Containers across', 1, 10, 6], ['along', 'Containers along', 1, 5, 2], ['height', 'Height in metres', 3, 600, 20]],
    make({across, along, height}) {
      const out = [];
      for (let i = 0; i < along; i++) for (let j = 0; j < across; j++) out.push(topAt(LONG, [(j - (across - 1) / 2) * LONG.w, (i - (along - 1) / 2) * LONG.l, height], [0, 0, 0]));
      return out;
    }},
  loop: {name: 'Loop', note: 'Drive in on the left side at speed and keep slightly right. A radius of 8 m needs about 75 km/h, 12 m about 90 km/h.', fields: [['radius', 'Radius in metres', 6, 14, 8]],
    make: ({radius}) => curve(radius, -360 / (2 * Math.PI * radius / SHORT.w) / 2, 360 - 360 / (2 * Math.PI * radius / SHORT.w) / 2, 0, 0.04, 9)},
  quarter: {name: 'Quarter pipe', note: 'Curves up from the ground to a wall. Good for wall rides.', fields: [['radius', 'Radius in metres', 6, 20, 10], ['wide', 'Containers wide', 1, 3, 1]],
    make({radius, wide}) {
      const out = [];
      for (let j = 0; j < wide; j++) for (const it of curve(radius, 0, 85, 0, 0.04, 0)) out.push({...it, p: [it.p[0] + (j - (wide - 1) / 2) * SHORT.l, it.p[1], it.p[2]]});
      return out;
    }},
  wall: {name: 'Container wall', note: 'Containers side by side and stacked.', fields: [['along', 'Containers along', 1, 8, 3], ['high', 'Containers high', 1, 6, 2]],
    make({along, high}) {
      const out = [], ks = ['container_long', 'container_long_c', 'container_long_d'];
      for (let i = 0; i < high; i++) for (let j = 0; j < along; j++) out.push({k: ks[(i + j) % 3], p: [(j - (along - 1) / 2) * LONG.l, 0, i * LONG.h], r: [0, 0, 90], f: true});
      return out;
    }},
  gate: {name: 'Start line', note: 'An inflatable arch with a row of barriers on each side.', fields: [['barriers', 'Barriers on each side', 0, 10, 4]],
    make({barriers}) {
      const out = [{k: 'race_arch', p: [0, 0, 0], r: [0, 0, 0], f: true}];
      for (let i = 0; i < barriers; i++) for (const x of [-9.5, 9.5]) out.push({k: 'barrier', p: [x, 3 + i * 4.2, 0], r: [0, 0, 90], f: true});
      return out;
    }},
};

// ------------------------------------------------------------------------------------------------------ build codes
const b64 = {
  out: u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  in: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)),
};
const through = async (u, S) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(S)).arrayBuffer());
export async function encode(items, start) {
  const j = {i: items.map(x => [x.k, x.p.map(r3), x.r.map(r3), x.f ? 1 : 0, x.g || 0]), s: start ? start.map(r3) : null};
  return CODE + b64.out(await through(new TextEncoder().encode(JSON.stringify(j)), new CompressionStream('deflate-raw')));
}
const MAX_JSON = 200000;
export async function decode(text, known, limits) {
  const t = String(text).replace(/\s+/g, '');
  if (!t.startsWith(CODE) || t.length > 60000) throw new Error('code');
  const rd = new Blob([b64.in(t.slice(CODE.length))]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = [];
  let n = 0;
  for (;;) {                                              // never more than a build can be
    const {done, value} = await rd.read();
    if (done) break;
    if ((n += value.length) > MAX_JSON) { rd.cancel(); throw new Error('code'); }
    parts.push(value);
  }
  const j = JSON.parse(await new Blob(parts).text());
  const vec = v => Array.isArray(v) && v.length === 3 && v.every(x => typeof x === 'number' && Number.isFinite(x));
  const inside = p => ['x', 'y', 'z'].every((a, i) => limits.bounds[a][0] <= p[i] && p[i] <= limits.bounds[a][1]);
  if (!Array.isArray(j?.i) || j.i.length > limits.maxItems) throw new Error('code');
  const items = j.i.map(x => {
    if (!Array.isArray(x) || !known.has(x[0]) || !vec(x[1]) || !vec(x[2]) || !inside(x[1]) || !(Number.isInteger(x[4]) && x[4] >= 0 && x[4] <= 255)) throw new Error('code');
    return {k: x[0], p: x[1], r: x[2].map(wrap), f: !!x[3], g: x[4]};
  });
  if (items.filter(x => x.k.startsWith('v:')).length > limits.maxVehicles) throw new Error('code');
  if (j.s !== null && !(vec(j.s) && inside(j.s))) throw new Error('code');
  return {items, start: j.s};
}

// ---------------------------------------------------------------------------------------------------------- the page
export function createBuilder(o) {
  const {esc, ic, nf} = o, C = o.read.catalogue, LIM = o.read;
  const thing = new Map([...C.objects.map(x => [x.k, x]), ...C.vehicles.map(x => [x.k, x])]);
  const isCar = k => k.startsWith('v:');
  const nameOf = k => thing.get(k)?.name || k;
  let nextId = 1, V3 = null, view = null, D = null, gone = false;
  const withId = x => ({id: nextId++, k: x.k, p: [...x.p], r: [...x.r], f: x.f !== false, g: x.g || 0});
  const saved = {items: o.read.items.map(withId), start: null};
  const S = {items: (o.draft?.items || o.read.items).map(withId), start: o.draft?.start ? [...o.draft.start] : null, sel: new Set(), step: 0.5, turn: 15, stick: true,
    tab: 'pieces', q: '', group: 'road', piece: 'ramp', vals: {}, undo: [], redo: [], sec: 'sel', look: 'sat', removeOthers: !!o.draft?.removeOthers, note: '', status: ''};
  const plain = x => ({k: x.k, p: x.p.map(r3), r: x.r.map(v => r3(wrap(v))), f: x.f, g: x.g});
  const same = (a, b) => JSON.stringify(a.map(plain)) === JSON.stringify(b.map(plain));
  const cars = () => S.items.filter(x => isCar(x.k)).length;

  const RAIL = [['sel', 'Selected', 'focus'], ['all', 'Placed', 'checklist'], ['start', 'Start', 'flag'], ['share', 'Share', 'copy']];
  const TIPS = 'save-garage-builder-tips';
  const el = document.createElement('div');
  el.className = 'st mbs';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Map builder');
  el.tabIndex = -1; el.dataset.side = 'lib';
  const cam = (a, label, icon, more = '') => `<button type="button" data-mb="${a}" aria-label="${label}" title="${label}" ${more}>${ic(icon)}</button>`;
  el.innerHTML = `
    <header class="st-top">
      <button type="button" class="st-icon" data-mb="close" aria-label="Close the builder" title="Close the builder">${ic('x')}</button>
      <span class="st-brand">Map builder</span>${o.tag || ''}
      <span class="st-title"><b data-no-i18n>${esc(o.title || '')}</b></span>
      <span class="st-sp"></span>
      <span class="st-count" data-mb-count></span>
      <span class="mb-seg mb-side" role="group" aria-label="What to show">${[['lib', 'Add'], ['panel', 'Edit']].map(([k, n]) => `<button type="button" data-mb="side" data-to="${k}" aria-pressed="${k === 'lib'}">${n}</button>`).join('')}</span>
      <button type="button" class="st-icon st-help" data-mb="tips" aria-pressed="false" aria-label="How the Map builder works" title="How the Map builder works">${ic('info')}</button>
      <span class="st-ur"><button type="button" class="st-icon" data-mb="undo" aria-label="Undo" title="Undo">${ic('undo')}</button><button type="button" class="st-icon" data-mb="redo" aria-label="Redo" title="Redo">${ic('redo')}</button></span>
      <button type="button" class="st-done" data-mb="close">${ic('check')}<span>Done</span></button>
    </header>
    <aside class="st-strip mb-lib" aria-label="What to add">
      <div class="st-rail mb-tabs" role="group" aria-label="What to add">${[['pieces', 'Pieces'], ['objects', 'Objects'], ['vehicles', 'Vehicles']].map(([k, n]) => `<button type="button" class="st-rail-b" data-mb-tab="${k}" aria-pressed="${k === 'pieces'}"><span class="st-rail-t">${n}</span></button>`).join('')}</div>
      <div class="mb-list" data-mb-lib></div>
    </aside>
    <section class="st-view">
      <div class="st-stage" data-mb-view><p class="mb-wait">${ic('spinner')}<span>Loading the map…</span></p></div>
      <div class="mb-over mb-over-t">
        <div class="mb-seg" role="group" aria-label="Map look">${[['sat', 'Satellite'], ['map', 'Map']].map(([k, n]) => `<button type="button" data-mb="look" data-to="${k}" aria-pressed="${k === 'sat'}">${n}</button>`).join('')}</div>
        <label class="mb-pick"><span class="vh">Go to</span><select data-mb-goto><option value="">Go to…</option><option value="airport">Airport grounds</option><option value="bay">Over the bay</option><option value="now">Where the save loads in</option><option value="build">My build</option></select></label>
        <button type="button" class="mb-flat" data-mb="whole" aria-pressed="false">${ic('pin')}<span>Choose on the map</span></button>
      </div>
      <p class="mb-hint" data-mb-hint hidden>Click the place where you want to build.</p>
      <p class="mb-load" data-mb-load hidden>${ic('spinner')}<span>Loading models…</span></p>
      <p class="st-toast mb-toast" data-mb-msg role="status" hidden></p>
      <div class="st-cams" role="group" aria-label="View controls">${cam('in', 'Closer', 'plus')}${cam('out', 'Farther', 'minus')}${cam('top', 'From above', 'eye')}${cam('fit', 'Show my build', 'focus')}</div>
      <div class="mb-over mb-over-b" role="group" aria-label="Building tools">
        <label class="mb-pick"><span>Move by</span><select data-mb-step>${[0.1, 0.5, 1, 5].map(v => `<option value="${v}" ${v === 0.5 ? 'selected' : ''}>${v} m</option>`).join('')}</select></label>
        <label class="mb-pick"><span>Turn by</span><select data-mb-turn>${[1, 5, 15, 45, 90].map(v => `<option value="${v}" ${v === 15 ? 'selected' : ''}>${v}°</option>`).join('')}</select></label>
        <label class="mb-check"><input type="checkbox" data-mb-stick checked><span>Snap edges together</span></label>
      </div>
    </section>
    <aside class="st-panel">
      <nav class="st-rail mb-rail" aria-label="Sections">${RAIL.map(([k, n, icon]) => `<button type="button" class="st-rail-b" data-mb-sec="${k}" aria-pressed="${k === 'sel'}"><span class="st-rail-ic">${ic(icon)}</span><span class="st-rail-t">${n}</span></button>`).join('')}</nav>
      <section class="st-tips" data-mb-tips hidden aria-labelledby="mb-tips-h"><h4 class="st-gh"><span id="mb-tips-h">${ic('info')}<span>How the Map builder works</span></span><button type="button" class="st-chip st-gh-act" data-mb="tipsok">${ic('check')}<span>Got it</span></button></h4>
        <ul>${['Pick something on the left, or drag it onto the ground. Ready pieces are ramps, decks, loops and walls built for you.', 'Click a piece to select it, and drag it to move it. Hold Shift to select more than one.', 'Drag the arrow for the height, and the ring to turn.',
    'Drag an empty spot to look around, drag with the right button (or two fingers) to move, and use the wheel or a pinch to zoom. Double-click the ground to go there.', 'Arrow keys move what is selected, Page Up and Page Down change the height, Q and E turn it.',
    'G puts it on the ground, Ctrl and D copies it, Delete removes it, Ctrl and Z undoes.', 'Nothing is written until you select Save edits at the bottom of the page.'].map(x => `<li>${x}</li>`).join('')}</ul></section>
      <div class="st-list mb-secs">
        <section class="mb-part" data-mb-sel data-sec="sel"></section>
        <section class="mb-part" data-mb-all data-sec="all" hidden></section>
        <section class="mb-part" data-mb-start data-sec="start" hidden></section>
        <section class="mb-part mb-code" data-sec="share" hidden>
          <h4 class="st-gh">Share this build</h4>
          <p class="st-note">Copy a code of what you built, or paste a friend’s code to load theirs. A code only holds the objects, never your save.</p>
          <button type="button" class="st-chip" data-mb="copy">${ic('copy')}<span>Copy the code</span></button>
          <label class="vh" for="mb-code">Build code</label><textarea id="mb-code" rows="4" spellcheck="false" placeholder="Paste a build code here" data-mb-paste></textarea>
          <button type="button" class="st-chip" data-mb="paste">${ic('download')}<span>Load this code</span></button>
        </section>
      </div>
    </aside>`;
  const $ = q => el.querySelector(q);

  // ---- sizes and heights
  const boxOf = k => thing.get(k)?.box || [-1, -2.35, -0.55, 1, 2.35, 0.85];
  const corners = it => { const [x0, y0, z0, x1, y1, z1] = boxOf(it.k), out = []; for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) out.push(moved(it.p, it.r, [x, y, z])); return out; };
  const span = list => { const c = list.flatMap(corners); return {lo: [0, 1, 2].map(i => Math.min(...c.map(p => p[i]))), hi: [0, 1, 2].map(i => Math.max(...c.map(p => p[i])))}; };
  // the height a selection stands on: its lowest point, or for something you drive up (a ramp, a loop) the lowest edge of
  // its tops, so the way on stays level with the ground
  function foot(list) {
    if (!list.some(it => { const n = matrix(it.r)[2][2]; return n < 0.998 && !isCar(it.k); })) return span(list).lo[2];
    const z = list.filter(it => matrix(it.r)[2][2] > 0.05).flatMap(it => corners(it).filter((_, i) => i % 2 === 1).map(p => p[2]));
    return z.length ? Math.min(...z) : span(list).lo[2];
  }
  const floor = (x, y) => D && V3 ? V3.floorAt(D, x, y) : 0;
  // the surface to stand something on at x, y: the ground, or the top of what is there up to the height limit
  function surface(x, y, below = Infinity, skip = new Set()) {
    let z = floor(x, y);
    for (const it of S.items) {
      if (skip.has(it.id) || isCar(it.k)) continue;       // nothing is stood on a car by itself: it goes beside it
      const b = boxOf(it.k), m = matrix(it.r);
      if (m[2][2] < 0.5) continue;                        // on its side or upside down: not a floor
      // the top face's height straight above x, y
      const n = [m[0][2], m[1][2], m[2][2]], c = moved(it.p, it.r, [0, 0, b[5]]);
      const h = c[2] - (n[0] * (x - c[0]) + n[1] * (y - c[1])) / n[2], v = [x - it.p[0], y - it.p[1], h - it.p[2]];
      const lx = m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], ly = m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2];
      if (lx >= b[0] - 0.05 && lx <= b[3] + 0.05 && ly >= b[1] - 0.05 && ly <= b[4] + 0.05 && h <= below && h > z) z = h;
    }
    return z;
  }
  const chosen = () => S.items.filter(x => S.sel.has(x.id));
  const middle = list => { const b = span(list); return [0, 1, 2].map(i => (b.lo[i] + b.hi[i]) / 2); };

  // ---- changes, with undo
  const snap = () => ({items: S.items.map(x => ({...x, p: [...x.p], r: [...x.r]})), start: S.start && [...S.start], sel: [...S.sel], removeOthers: S.removeOthers});
  function put(s) { S.items = s.items; S.start = s.start; S.removeOthers = s.removeOthers; S.sel = new Set(s.sel.filter(id => id === 'start' ? s.start : s.items.some(x => x.id === id))); }
  function change(fn, quiet) {
    const was = snap();
    if (fn() === false) return false;
    S.undo.push(was); if (S.undo.length > 100) S.undo.shift();
    S.redo = [];
    after(quiet);
    return true;
  }
  function after(quiet) {
    if (!quiet) say('');
    const items = S.items.map(plain), touched = !same(S.items, saved.items);
    const edit = touched || S.start || S.removeOthers ? {...(touched ? {items} : {}), ...(S.start ? {start: S.start.map(r3)} : {}), ...(S.removeOthers ? {removeOthers: true} : {})} : null;
    o.onChange(edit, {placed: items.length, vehicles: cars(), before: saved.items.length});
    draw();
  }
  let sayT = 0;
  const say = t => { S.status = t; const m = $('[data-mb-msg]'); m.textContent = t; m.hidden = !t; clearTimeout(sayT); if (t) sayT = setTimeout(() => { m.hidden = true; }, 7000); };
  function room(list) {
    const n = S.items.length + list.length, v = cars() + list.filter(x => isCar(x.k)).length;
    if (n > LIM.maxItems) { say(`That would be ${n} places, and a build can have ${LIM.maxItems}. Remove something first.`); return false; }
    if (v > LIM.maxVehicles) { say(`That would be ${v} vehicles, and a build can have ${LIM.maxVehicles}.`); return false; }
    return true;
  }
  const inside = it => ['x', 'y', 'z'].every((a, i) => LIM.bounds[a][0] <= it.p[i] && it.p[i] <= LIM.bounds[a][1]);
  const freePiece = () => { const used = new Set(S.items.map(x => x.g)); for (let g = 1; g < 256; g++) if (!used.has(g)) return g; return 0; };
  const target = () => view ? view.where() : {x: S.items[0]?.p[0] ?? -2264, y: S.items[0]?.p[1] ?? -1250, z: 0};
  // clear of what is there already: one step on to the side until nothing starts at the same place
  function clear(list) {
    const b = span(list), w = b.hi[0] - b.lo[0] + 1;
    const hit = q => S.items.some(it => { const c = span([it]); return [0, 1, 2].every(i => c.lo[i] < q.hi[i] - 0.05 && c.hi[i] > q.lo[i] + 0.05); });
    let dx = 0;
    for (let i = 0; i < 40; i++) {
      const q = {lo: [b.lo[0] + dx, b.lo[1], b.lo[2]], hi: [b.hi[0] + dx, b.hi[1], b.hi[2]]};
      if (!hit(q)) break;
      dx += w / 2;
    }
    return dx;
  }
  function add(list, keepPlace) {
    if (!room(list)) return;
    const fresh = list.map(withId);
    if (!keepPlace) { const dx = clear(fresh); for (const it of fresh) it.p[0] += dx; }
    if (!fresh.every(inside)) { say('That is outside the map.'); return; }
    S.sec = 'sel';
    change(() => { S.items.push(...fresh); S.sel = new Set(fresh.map(x => x.id)); });
    const m = middle(fresh), t = target();
    if (view && Math.hypot(m[0] - t.x, m[1] - t.y) > view.distance() * 0.6) view.look(m[0], m[1], m[2], Math.max(view.distance(), 30));
  }
  function addThing(k, at) {
    const t = at || target(), b = boxOf(k), z = surface(t.x, t.y, Math.max(t.z, floor(t.x, t.y)) + 3);
    add([{k, p: [r2(t.x), r2(t.y), r2(z - b[2] + 0.01)], r: [0, 0, 0], f: !isCar(k), g: 0}], !!at);
  }
  function addPiece(id, at) {
    const P = PIECES[id], v = Object.fromEntries(P.fields.map(([k, , lo, hi, d]) => [k, Math.min(hi, Math.max(lo, Number(S.vals[id + k] ?? d) || d))]));
    const t = at || target(), z = surface(t.x, t.y, Math.max(t.z, floor(t.x, t.y)) + 3), g = freePiece();
    add(P.make(v).map(x => ({...x, p: [r2(x.p[0] + t.x), r2(x.p[1] + t.y), r2(x.p[2] + z)], r: x.r.map(r3), g})), !!at);
  }
  // moving, raising and turning a list of items; turned together round their middle
  const shift = (list, d) => list.forEach(it => { it.p = it.p.map((v, i) => r2(v + d[i])); });
  function spin(list, a, mid) {
    const c = Math.cos(a * RAD), s = Math.sin(a * RAD);
    for (const it of list) { const x = it.p[0] - mid[0], y = it.p[1] - mid[1]; if (list.length > 1) { it.p[0] = r2(mid[0] + x * c - y * s); it.p[1] = r2(mid[1] + x * s + y * c); } it.r[2] = r3(wrap(it.r[2] + a)); }
  }
  // edges that nearly meet are brought together: in the moved thing's own direction, against others turned a quarter or not
  function stickTo(list, d) {
    if (!S.stick || !list.length) return d;
    const h = list[0].r[2], c = Math.cos(-h * RAD), s = Math.sin(-h * RAD), ids = new Set(list.map(x => x.id)), turnIn = p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
    const ext = L => { const q = L.flatMap(corners).map(turnIn); return [0, 1, 2].map(i => [Math.min(...q.map(p => p[i])), Math.max(...q.map(p => p[i]))]); };
    const me = ext(list), move = turnIn([d[0], d[1], 0]);
    for (const i of [0, 1]) me[i] = me[i].map(v => v + move[i]);
    let best = [null, null];
    for (const it of S.items) {
      if (ids.has(it.id) || Math.abs(wrap((it.r[2] - h) * 4)) > 4) continue;
      const ot = ext([it]);
      if (ot[2][0] > me[2][1] + 1 || ot[2][1] < me[2][0] - 1) continue;
      for (const i of [0, 1]) {
        const j = 1 - i;
        if (ot[j][0] > me[j][1] + 1 || ot[j][1] < me[j][0] - 1) continue;
        for (const v of [ot[i][1] - me[i][0], ot[i][0] - me[i][1], ot[i][0] - me[i][0], ot[i][1] - me[i][1]]) if (Math.abs(v) < 0.7 && (best[i] === null || Math.abs(v) < Math.abs(best[i]))) best[i] = v;
      }
    }
    const f = [best[0] || 0, best[1] || 0];
    return [d[0] + f[0] * c + f[1] * s, d[1] - f[0] * s + f[1] * c];
  }
  // ---- the 3D view's drags: worked out from where the drag began
  let from = null;
  function drag(kind, v, phase) {
    if (phase === 'start') { from = {was: snap(), items: chosen().map(x => ({id: x.id, p: [...x.p], r: [...x.r]})), start: S.sel.has('start') && S.start ? [...S.start] : null}; return; }
    if (!from) return;
    if (v === undefined || v === null) { if (phase === 'end') from = null; return; }
    const list = chosen(), st = S.step, q = x => Math.round(x / st) * st;
    list.forEach(it => { const f = from.items.find(x => x.id === it.id); it.p = [...f.p]; it.r = [...f.r]; });
    if (from.start) S.start = [...from.start];
    if (kind === 'xy') { const d = stickTo(list, [q(v[0]), q(v[1])]); shift(list, [d[0], d[1], 0]); if (from.start) { S.start[0] = r2(S.start[0] + d[0]); S.start[1] = r2(S.start[1] + d[1]); } }
    else if (kind === 'z') { shift(list, [0, 0, q(v)]); if (from.start) S.start[2] = r2(S.start[2] + q(v)); }
    else if (list.length) spin(list, Math.round(v / S.turn) * S.turn, middle(list));
    if (phase === 'end') {
      const was = from.was;
      from = null;
      if (![...S.items].every(inside)) { put(was); say('That is outside the map.'); draw(); return; }
      S.undo.push(was); S.redo = [];
      after();
    } else show();
  }

  // ---- what a button or a key does
  const NEXT = {ahead: [0, 1, 0], behind: [0, -1, 0], left: [-1, 0, 0], right: [1, 0, 0], top: [0, 0, 1]};
  const acts = {
    undo() { const s = S.undo.pop(); if (s) { S.redo.push(snap()); put(s); after(); } },
    redo() { const s = S.redo.pop(); if (s) { S.undo.push(snap()); put(s); after(); } },
    top() { view?.top(); }, in() { view?.zoom(1.4); }, out() { view?.zoom(1 / 1.4); },
    fit() { fit(true); },
    whole() { if (view) { if (view.far()) go('build'); else view.whole(); } },
    look(b) { S.look = b.dataset.to; view?.setLook(S.look); for (const x of el.querySelectorAll('[data-mb="look"]')) x.setAttribute('aria-pressed', String(x.dataset.to === S.look)); },
    close() { close(); },
    side(b) { side(b.dataset.to); }, tips() { side('panel'); tips($('[data-mb-tips]').hidden); }, tipsok() { tips(false); $('[data-mb="tips"]').focus({preventScroll: true}); },
    del() { if (!S.sel.size) return; change(() => { if (S.sel.has('start')) S.start = null; S.items = S.items.filter(x => !S.sel.has(x.id)); S.sel = new Set(); }); },
    copyit() { const L = chosen(); if (!L.length) return; const w = span(L), g = new Set(L.map(x => x.g)).size === 1 && L[0].g ? freePiece() : 0; add(L.map(x => ({...x, p: [r2(x.p[0] + w.hi[0] - w.lo[0]), x.p[1], x.p[2]], g})), true); },
    next(b) {
      const it = chosen()[0], v = NEXT[b.dataset.to], bx = boxOf(it.k);
      const d = [0, 1, 2].map(i => v[i] * (bx[i + 3] - bx[i]));
      add([{...it, p: moved(it.p, it.r, d).map(r2)}], true);
    },
    piece() { const g = chosen()[0]?.g; if (g) { S.sel = new Set(S.items.filter(x => x.g === g).map(x => x.id)); draw(); } },
    ground() {
      const L = chosen(), st = S.sel.has('start');
      if (!L.length && !st) return;
      change(() => {
        if (L.length) { const m = middle(L), lo = foot(L); shift(L, [0, 0, surface(m[0], m[1], lo + 0.5, S.sel) + 0.01 - lo]); }
        if (st) S.start[2] = r2(surface(S.start[0], S.start[1], S.start[2] + 0.5));
      });
    },
    up() { nudge([0, 0, S.step]); }, down() { nudge([0, 0, -S.step]); },
    left() { turnBy(S.turn); }, right() { turnBy(-S.turn); },
    pick(b) { const id = b.dataset.id === 'start' ? 'start' : Number(b.dataset.id); S.sel = new Set([id]); fit(false); draw(); },
    show() { fit(false); },
    all() { S.sel = new Set(S.items.map(x => x.id)); draw(); },
    empty() { change(() => { S.items = []; S.sel = new Set(); }); },
    start() {                                            // on top of what is selected, or next to a vehicle
      const L = chosen(), t = target(), car = new Set(S.items.filter(x => isCar(x.k)).map(x => x.id));
      let p;
      if (L.length === 1 && isCar(L[0].k)) { p = moved(L[0].p, [0, 0, L[0].r[2]], [boxOf(L[0].k)[0] - 1.2, 0, 0]); p[2] = surface(p[0], p[1], span(L).lo[2] + 1, car); }
      else if (L.length) { const m = middle(L); p = [m[0], m[1], surface(m[0], m[1], Infinity, car)]; } else p = [t.x, t.y, surface(t.x, t.y, Math.max(t.z, floor(t.x, t.y)) + 3, car)];
      change(() => { S.start = p.map(r2); S.sel = new Set(['start']); });
    },
    nostart() { change(() => { S.start = null; S.sel.delete('start'); }); },
    others() { change(() => { S.removeOthers = !S.removeOthers; }); },
    async copy() {
      try { await navigator.clipboard.writeText(await encode(S.items, S.start)); say('The build code is copied.'); }
      catch { $('[data-mb-paste]').value = await encode(S.items, S.start); $('[data-mb-paste]').select(); say('Copy the code from the box.'); }
    },
    async paste() {
      const box = $('[data-mb-paste]');
      if (!box.value.trim()) { box.focus(); return; }
      let got;
      try { got = await decode(box.value, thing, LIM); } catch { say('This isn’t a build code from Save Garage, or part of it is missing.'); return; }
      change(() => { S.items = got.items.map(withId); S.start = got.start; S.sel = new Set(); });
      box.value = ''; fit(true); say('The build is loaded. Undo brings yours back.');
    },
    addpiece() { addPiece(S.piece); },
    add(b) { addThing(b.dataset.k); },
  };
  function nudge(d) {
    const L = chosen(), st = S.sel.has('start');
    if (!L.length && !st) return;
    change(() => { shift(L, d); if (st) S.start = S.start.map((v, i) => r2(v + d[i])); if (!L.every(inside)) { shift(L, d.map(v => -v)); return false; } });
  }
  const turnBy = a => { const L = chosen(); if (L.length) change(() => spin(L, a, middle(L))); };

  // a phone has room for one of the two columns under the view
  function side(k) { el.dataset.side = k; for (const x of el.querySelectorAll('[data-mb="side"]')) x.setAttribute('aria-pressed', String(x.dataset.to === k)); }
  function tips(on) { $('[data-mb-tips]').hidden = !on; $('[data-mb="tips"]').setAttribute('aria-pressed', String(on)); if (!on) try { localStorage.setItem(TIPS, '1'); } catch { /* full or private */ } }

  // ---- where to build
  const PLACES = {airport: [-2264, -1230, 4.1], bay: [120, 1700, 60]};
  function go(to) {
    if (!view) return;
    if (to === 'build') { if (S.items.length || S.start) { fit(true); return; } to = 'airport'; }
    const p = to === 'now' ? o.position && [o.position.x, o.position.y, o.position.z] : PLACES[to];
    if (!p) return;
    view.look(p[0], p[1], to === 'bay' ? 0 : floor(p[0], p[1]), 110);
  }
  function fit(all) {
    const L = all ? S.items : chosen(), st = S.start && (all || S.sel.has('start'));
    if (!view) return;
    if (!L.length) { if (st) view.look(...S.start, 25); return; }
    const b = span(L), m = middle(L);
    view.look(m[0], m[1], m[2], Math.min(900, Math.max(14, Math.hypot(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1], b.hi[2] - b.lo[2]) * 1.25)));
  }

  // ---- drawing
  function show() {                                       // the 3D view only
    if (!view) return;
    const list = S.items.map(x => ({id: x.id, key: x.k, thing: thing.get(x.k), p: x.p, r: x.r}));
    if (S.start) list.push({id: 'start', key: 'start', start: true, p: S.start, r: [0, 0, 0]});
    view.set(list, S.sel);
  }
  const propPic = k => `<img src="art/props/${esc(k)}.webp" alt="" width="240" height="160" loading="lazy" decoding="async" draggable="false">`;
  function drawLib() {
    const box = $('[data-mb-lib]'), at = box.scrollTop;
    for (const b of el.querySelectorAll('[data-mb-tab]')) { const on = b.dataset.mbTab === S.tab; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('is-on', on); }
    if (S.tab === 'pieces') {
      box.innerHTML = Object.entries(PIECES).map(([id, P]) => `<div class="mb-piece${S.piece === id ? ' is-open' : ''}">
        <button type="button" class="mb-item" data-mb-piece="${id}" aria-expanded="${S.piece === id}"><i class="mb-shape" aria-hidden="true">${pieceArt(id)}</i><span>${P.name}</span></button>
        ${S.piece === id ? `<div class="mb-form"><p class="st-note">${P.note}</p>${P.fields.map(([k, n, lo, hi, d]) => `<label><span>${n}</span><input type="number" min="${lo}" max="${hi}" step="1" value="${esc(S.vals[id + k] ?? d)}" data-mb-val="${id + k}"></label>`).join('')}
          <button type="button" class="btn small primary" data-mb="addpiece">${ic('plus')}<span>Add it</span></button></div>` : ''}</div>`).join('');
    } else {
      const car = S.tab === 'vehicles', groups = car ? C.kinds : C.groups, q = S.q.trim().toLowerCase();
      if (!groups.some(([k]) => k === S.group)) S.group = groups[0][0];
      box.innerHTML = `<label class="st-search mb-find">${ic('search')}<input type="search" placeholder="Search" aria-label="Search" autocomplete="off" value="${esc(S.q)}" data-mb-q></label>
        <label class="mb-kind"${q ? ' hidden' : ''}><span>Kind</span><select data-mb-group>${groups.map(([k, n]) => `<option value="${k}"${k === S.group ? ' selected' : ''}>${n}</option>`).join('')}</select></label><p class="mb-n" data-mb-n aria-live="polite"></p><div class="mb-cards" data-mb-found></div>`;
      drawFound();
    }
    box.scrollTop = at;
  }
  // a ready piece from the side, as a small drawing
  function pieceArt(id) {
    const P = {ramp: 'M3 27 41 10v5L3 31z', deck: 'M4 12h40v5H4zM9 17v13M39 17v13', loop: 'M24 5a12.5 12.5 0 1 0 .1 0zM24 10a7.5 7.5 0 1 1-.1 0z', quarter: 'M6 30h12C31 30 40 21 40 6h-5c0 12-7 19-17 19H6z',
      wall: 'M5 8h18v10H5zM25 8h18v10H25zM5 20h18v10H5zM25 20h18v10H25z', gate: 'M7 31V20C7 11 14 5 24 5s17 6 17 15v11h-6V21c0-6-4-10-11-10s-11 4-11 10v10z'}[id];
    return `<svg viewBox="0 0 48 36" fill-rule="evenodd"><path d="${P}"/></svg>`;
  }
  function drawFound() {
    const car = S.tab === 'vehicles', q = S.q.trim().toLowerCase(), tr = t => (window.SGI18N?.tr(t) || t);
    const L = (car ? C.vehicles : C.objects).filter(x => q ? `${x.name} ${x.make || ''} ${car ? '' : tr(x.name)}`.toLowerCase().includes(q) : (x.kind || x.group) === S.group);
    const size = b => `${nf.format(Math.round((b[3] - b[0]) * 10) / 10)} × ${nf.format(Math.round((b[4] - b[1]) * 10) / 10)} × ${nf.format(Math.round((b[5] - b[2]) * 10) / 10)} m`;
    const f = $('[data-mb-found]'), n = $('[data-mb-n]');
    if (n) n.textContent = car ? (L.length === 1 ? '1 vehicle' : `${nf.format(L.length)} vehicles`) : L.length === 1 ? '1 object' : `${nf.format(L.length)} objects`;
    if (f) f.innerHTML = L.length ? L.map(x => `<button type="button" class="mb-tile" data-mb="add" data-k="${esc(x.k)}"><span class="mb-pic${car ? ' is-car' : ''}">${car ? o.carPic(x.k.slice(2)) : propPic(x.k)}</span><b${car ? ' data-no-i18n' : ''}>${esc(x.name)}</b><small data-no-i18n>${car ? esc(x.make) : size(x.box)}</small></button>`).join('') : `<p class="st-note">Nothing found.</p>`;
  }
  function drawSel() {
    const L = chosen(), box = $('[data-mb-sel]'), one = L.length === 1 && !S.sel.has('start') ? L[0] : null;
    if (box.contains(document.activeElement) && document.activeElement.matches('input[type="number"]')) return;   // typing in it
    if (!S.sel.size) { box.innerHTML = `<h4 class="st-gh">Selected</h4><p class="st-note">${S.items.length ? 'Click a piece in the view to move, turn or copy it.' : 'Pick something on the left to add it to the middle of the view, or drag it onto the ground.'}</p>`; return; }
    const btn = (a, icon, text, more = '') => `<button type="button" class="st-chip" data-mb="${a}" ${more}>${icon ? ic(icon) : ''}<span>${text}</span></button>`;
    const p = one ? one.p : S.sel.has('start') && !L.length ? S.start : null, num = (a, i, label, v, st) => `<label><span>${label}</span><input type="number" step="${st}" value="${r2(v)}" data-mb-num="${a}" data-i="${i}"></label>`;
    const above = p ? r2((one ? foot([one]) : p[2]) - floor(p[0], p[1])) : r2(foot(L) - floor(...middle(L)));
    const allFixed = L.length && L.every(x => x.f);
    box.innerHTML = `${one ? `<div class="mb-big-pic">${isCar(one.k) ? o.carPic(one.k.slice(2)) : propPic(one.k)}</div>` : ''}<h4 class="st-gh">${one ? `<span ${isCar(one.k) ? 'data-no-i18n' : ''}>${esc(nameOf(one.k))}</span>` : S.sel.has('start') && !L.length ? 'Where you start' : `${L.length} pieces selected`}</h4>
      <p class="st-note">${above > 0.05 ? `${nf.format(above)} m above the ground.` : above < -0.05 ? `${nf.format(-above)} m into the ground.` : 'On the ground.'}</p>
      <div class="mb-row mb-duo">${L.length ? btn('left', 'undo', 'Turn left') + btn('right', 'redo', 'Turn right') : ''}${btn('up', '', 'Higher')}${btn('down', '', 'Lower')}${btn('ground', 'download', 'Put it down')}${btn('show', 'focus', 'Look at it')}
        ${L.length ? btn('copyit', 'copy', 'Copy') : ''}${one?.g && S.items.filter(x => x.g === one.g).length > 1 ? btn('piece', 'cube', 'Select the whole piece') : ''}${btn('del', 'trash', 'Remove')}</div>
      ${one ? `<p class="mb-lab">Add another one</p><div class="mb-row mb-duo">${[['ahead', 'In front'], ['behind', 'Behind'], ['left', 'Left'], ['right', 'Right'], ['top', 'On top']].map(([k, n]) => btn('next', '', n, `data-to="${k}"`)).join('')}</div>` : ''}
      ${p ? `<div class="mb-nums">${num('p', 0, 'X (east)', p[0], 0.1)}${num('p', 1, 'Y (north)', p[1], 0.1)}${num('p', 2, 'Z (height)', p[2], 0.1)}${one ? num('r', 2, 'Heading', one.r[2], 1) + num('r', 0, 'Slope', one.r[0], 1) + num('r', 1, 'Lean', one.r[1], 1) : ''}</div>` : ''}
      ${L.length ? `<label class="mb-check"><input type="checkbox" data-mb-fixed ${allFixed ? 'checked' : ''}><span>Fixed in place</span></label><p class="st-note">${L.some(x => isCar(x.k)) ? 'Leave this off for a vehicle you want to drive.' : 'Fixed pieces stay in the air and don’t move when hit.'}</p>` : ''}`;
  }
  function drawRest() {
    $('[data-mb="undo"]').disabled = !S.undo.length; $('[data-mb="redo"]').disabled = !S.redo.length;
    $('[data-mb="fit"]').disabled = !S.items.length;
    for (const b of el.querySelectorAll('[data-mb-sec]')) { const on = b.dataset.mbSec === S.sec; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('is-on', on); }
    for (const x of el.querySelectorAll('[data-sec]')) x.hidden = x.dataset.sec !== S.sec;
    $('[data-mb-count]').innerHTML = `<span>Placed</span> <b>${S.items.length}</b> / ${LIM.maxItems} · <span>Vehicles</span> <b>${cars()}</b> / ${LIM.maxVehicles}`;
    $('[data-mb-start]').innerHTML = `<h4 class="st-gh">Start the game here</h4><p class="st-note">${S.start ? 'The save loads you in at the yellow figure.' : 'Load in on your build instead of where you saved. Select the piece you want to stand on first.'}</p>
      ${S.start && S.start[2] - floor(S.start[0], S.start[1]) > 5 ? '<p class="st-note">If the game loads you before the deck, you fall. Try it at a low height first.</p>' : ''}
      <div class="mb-row mb-duo is-one"><button type="button" class="st-chip" data-mb="start">${ic('flag')}<span>${S.start ? 'Move the start here' : 'Start here'}</span></button>${S.start ? `<button type="button" class="st-chip" data-mb="nostart">${ic('x')}<span>Load in where I saved</span></button>` : ''}</div>`;
    const list = $('.mb-all'), y = list ? list.scrollTop : 0;
    $('[data-mb-all]').innerHTML = `<h4 class="st-gh">Everything placed</h4>${S.items.length ? `<div class="mb-row"><button type="button" class="st-chip" data-mb="all"><span>Select everything</span></button><button type="button" class="st-chip" data-mb="empty">${ic('trash')}<span>Remove everything</span></button></div>
      <ul class="mb-all">${S.items.map(x => `<li><button type="button" class="mb-item" data-mb="pick" data-id="${x.id}" aria-pressed="${S.sel.has(x.id)}"><i class="mb-thumb">${isCar(x.k) ? o.carPic(x.k.slice(2)) : propPic(x.k)}</i><span ${isCar(x.k) ? 'data-no-i18n' : ''}>${esc(nameOf(x.k))}</span><small data-no-i18n>${x.p.map(v => nf.format(Math.round(v))).join(', ')}</small></button></li>`).join('')}</ul>` : '<p class="st-note">Nothing yet.</p>'}
      ${o.read.others ? `<p class="st-note">This save also holds ${o.read.others} objects placed by the game or another tool. They are kept.</p><label class="mb-check"><input type="checkbox" data-mb="others" ${S.removeOthers ? 'checked' : ''}><span>Remove those too</span></label>` : ''}`;
    if (y) $('.mb-all').scrollTop = y;
  }
  function draw() { show(); drawSel(); drawRest(); }

  // ---- events: all of them on the page's own element
  el.addEventListener('click', e => {
    if (carried) { carried = false; e.preventDefault(); return; }            // the end of a drag, not a click
    const sc = e.target.closest('[data-mb-sec]'); if (sc) { S.sec = sc.dataset.mbSec; drawRest(); return; }
    const t = e.target.closest('[data-mb-tab]'); if (t) { S.tab = t.dataset.mbTab; S.q = ''; drawLib(); return; }
    const pc = e.target.closest('[data-mb-piece]'); if (pc) { S.piece = S.piece === pc.dataset.mbPiece ? '' : pc.dataset.mbPiece; drawLib(); el.querySelector(`[data-mb-piece="${pc.dataset.mbPiece}"]`)?.focus(); return; }
    const b = e.target.closest('[data-mb]');
    if (!b || b.disabled) return;
    const a = b.dataset.mb, sel = `[data-mb="${a}"]${b.dataset.to ? `[data-to="${b.dataset.to}"]` : ''}${b.dataset.id ? `[data-id="${b.dataset.id}"]` : ''}`;
    acts[a]?.(b);
    if (!b.isConnected) (el.querySelector(sel) || view?.canvas)?.focus({preventScroll: true});   // redrawn: the keyboard stays where it was
  });
  el.addEventListener('input', e => {
    const t = e.target;
    if (t.matches('[data-mb-q]')) { S.q = t.value; $('.mb-kind').hidden = !!S.q.trim(); drawFound(); }
    else if (t.matches('[data-mb-val]')) S.vals[t.dataset.mbVal] = t.value;
  });
  el.addEventListener('change', e => {
    const t = e.target;
    e.stopPropagation();
    if (t.matches('[data-mb-goto]')) { if (t.value) go(t.value); t.value = ''; view?.canvas.focus({preventScroll: true}); }
    else if (t.matches('[data-mb-group]')) { S.group = t.value; drawFound(); $('[data-mb-lib]')?.scrollTo?.(0, 0); }
    else if (t.matches('[data-mb-step]')) S.step = Number(t.value);
    else if (t.matches('[data-mb-turn]')) S.turn = Number(t.value);
    else if (t.matches('[data-mb-stick]')) S.stick = t.checked;
    else if (t.matches('[data-mb-fixed]')) change(() => { for (const x of chosen()) x.f = t.checked; });
    else if (t.matches('[data-mb-num]')) {
      const v = Number(t.value), i = Number(t.dataset.i), one = chosen()[0], what = t.dataset.mbNum;
      if (t.value.trim() === '' || !Number.isFinite(v)) { t.setAttribute('aria-invalid', 'true'); return; }
      if (what === 'p' && !(LIM.bounds['xyz'[i]][0] <= v && v <= LIM.bounds['xyz'[i]][1])) { t.setAttribute('aria-invalid', 'true'); say('That is outside the map.'); return; }
      t.setAttribute('aria-invalid', 'false');
      change(() => { if (one) one[what][i] = what === 'r' ? wrap(v) : v; else if (S.start) S.start[i] = v; });
    }
  });
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (S.sel.size) { S.sel = new Set(); draw(); view?.canvas.focus({preventScroll: true}); } else close();
      return;
    }
    if (e.key === 'Tab') {                               // the keyboard stays in the studio
      const f = [...el.querySelectorAll('button, input, select, textarea, canvas, [href]')].filter(x => !x.disabled && x.offsetParent), i = f.indexOf(document.activeElement);
      if (f.length && (e.shiftKey ? i <= 0 : i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
      return;
    }
    const cmd = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (e.target.closest('input, select, textarea')) return;
    if (cmd && k === 'z') { e.preventDefault(); acts[e.shiftKey ? 'redo' : 'undo'](); return; }
    if (cmd && k === 'y') { e.preventDefault(); acts.redo(); return; }
    if (e.target !== view?.canvas) return;                // the rest only with the view in focus, so a list keeps its keys
    if (cmd && k === 'd') { e.preventDefault(); acts.copyit(); return; }
    if (cmd && k === 'a') { e.preventDefault(); acts.all(); return; }
    if (cmd || e.altKey) return;
    const dirs = {arrowup: 0, arrowleft: 90, arrowdown: 180, arrowright: 270};
    if (k in dirs) {
      e.preventDefault();
      const a = Math.round((S.sel.size ? view.heading() : view.heading() * 1) / (S.sel.size ? 90 : 1)) * (S.sel.size ? 90 : 1) + dirs[k], d = S.sel.size ? S.step * (e.shiftKey ? 5 : 1) : view.distance() * 0.12;
      const v = [r3(-Math.sin(a * RAD) * d), r3(Math.cos(a * RAD) * d), 0];
      if (S.sel.size) nudge(v); else view.pan(v[0], v[1]);
    } else if (k === 'pageup' || k === 'pagedown') { e.preventDefault(); nudge([0, 0, (k === 'pageup' ? 1 : -1) * S.step * (e.shiftKey ? 5 : 1)]); }
    else if (k === 'q' || k === 'e') turnBy(k === 'q' ? S.turn : -S.turn);
    else if (k === 'g') acts.ground();
    else if (k === 'delete' || k === 'backspace') { e.preventDefault(); acts.del(); }
    else if (k === '+' || k === '=') view.zoom(1.4);
    else if (k === '-') view.zoom(1 / 1.4);
  });

  // ---- from the list onto the ground: a tile or a ready piece dragged into the view
  let carry = null, carried = false;
  el.addEventListener('pointerdown', e => {
    carried = false;
    const b = e.target.closest('[data-mb="add"], [data-mb-piece]');
    if (!b || e.button || e.pointerType === 'touch') return;
    carry = {k: b.dataset.k, piece: b.dataset.mbPiece, x: e.clientX, y: e.clientY, pic: (b.querySelector('.mb-pic, .mb-shape') || b).cloneNode(true), on: false};
  });
  const carryMove = e => {
    if (!carry) return;
    if (!carry.on) { if (Math.hypot(e.clientX - carry.x, e.clientY - carry.y) < 8) return; carry.on = true; carry.pic.classList.add('mb-carry'); el.append(carry.pic); el.classList.add('is-carrying'); }
    carry.pic.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -60%)`;
    e.preventDefault();
  };
  const carryEnd = e => {
    const c = carry;
    carry = null;
    if (!c?.on) return;
    c.pic.remove(); el.classList.remove('is-carrying');
    carried = true; setTimeout(() => { carried = false; }, 0);
    const p = e.type === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY) === view?.canvas ? view.at(e.clientX, e.clientY) : null;
    if (!p) return;
    const at = {x: r2(p.x), y: r2(p.y), z: floor(p.x, p.y)};
    if (c.piece) addPiece(c.piece, at); else addThing(c.k, at);
    view.canvas.focus({preventScroll: true});
  };
  window.addEventListener('pointermove', carryMove); window.addEventListener('pointerup', carryEnd); window.addEventListener('pointercancel', carryEnd);
  el.addEventListener('dragstart', e => e.preventDefault());

  async function boot() {
    const box = $('[data-mb-view]');
    try {
      const tm = await import('./teleport-map.js');
      if (!tm.webglOK()) throw new Error('webgl');
      const assets = o.assets(), dataP = tm.loadData('map/'), m3 = import('./builder3d.js');
      D = await dataP; V3 = await m3;
      if (gone) return;
      view = await V3.createView(box, {D, assets, look: S.look, keepFrame: o.keepFrame, on: {drag,
        pick(id, more) { if (id === null) { if (!more) S.sel = new Set(); } else { S.sec = 'sel'; if (more) { if (S.sel.has(id)) S.sel.delete(id); else S.sel.add(id); } else S.sel = new Set([id]); } draw(); },
        moved(far) { $('[data-mb-hint]').hidden = !far; const b = $('[data-mb="whole"]'); if (b.getAttribute('aria-pressed') !== String(far)) b.setAttribute('aria-pressed', String(far)); },
        ground(x, y) { view.look(x, y, floor(x, y), view.far() ? 110 : Math.min(view.distance(), 110)); },
        loading(n) { $('[data-mb-load]').hidden = !n; },
        lost() { say('The 3D view stopped. Close the builder and open the tab again to bring it back.'); }}});
      if (gone) { view.dispose(); return; }
      box.querySelector('.mb-wait')?.remove();
      view.canvas.setAttribute('role', 'application');
      view.canvas.setAttribute('aria-label', 'Your build in 3D');
      const b = S.items.length ? span(S.items) : null, m = b && middle(S.items);
      if (b) view.look(m[0], m[1], m[2], Math.min(900, Math.max(14, Math.hypot(...[0, 1, 2].map(i => b.hi[i] - b.lo[i])) * 1.25)), true);
      else if (S.start) view.look(...S.start, 40, true); else view.look(PLACES.airport[0], PLACES.airport[1], floor(...PLACES.airport), 110, true);
    } catch (e) {
      console.error('Map builder', e);
      box.innerHTML = `<p class="mb-wait">The 3D view couldn’t be shown here. You can still add pieces and set their numbers on the right.</p>`;
    }
    draw();
  }

  // ---- opened over the page, and put away again
  let back = null, ready = null;
  function open() {
    if (el.isConnected) return ready;
    back = document.activeElement;
    document.body.append(el); document.body.classList.add('st-open');
    drawLib(); draw();
    let seen = false;
    try { seen = localStorage.getItem(TIPS) === '1'; } catch { /* private */ }
    if (!seen) { $('[data-mb-tips]').hidden = false; $('[data-mb="tips"]').setAttribute('aria-pressed', 'true'); }
    el.focus({preventScroll: true});
    if (ready) view?.resize(); else ready = boot();
    return ready;
  }
  function close(quiet) {
    if (!el.isConnected) return;
    el.remove(); document.body.classList.remove('st-open');
    say('');
    if (!quiet) { o.onClose?.(); if (back?.isConnected) back.focus({preventScroll: true}); }
  }
  return {el, open, close, state: S, acts, add, addThing, addPiece, get ready() { return ready; }, get view() { return view; }, get isOpen() { return el.isConnected; }, redraw() { draw(); },
    summary: () => ({placed: S.items.length, vehicles: cars(), start: !!S.start}),
    reset() { put({items: saved.items.map(x => ({...x, p: [...x.p], r: [...x.r]})), start: null, sel: [], removeOthers: false}); S.undo = []; S.redo = []; draw(); },
    dispose() { gone = true; clearTimeout(sayT); close(true); window.removeEventListener('pointermove', carryMove); window.removeEventListener('pointerup', carryEnd); window.removeEventListener('pointercancel', carryEnd); view?.dispose(); }};
}

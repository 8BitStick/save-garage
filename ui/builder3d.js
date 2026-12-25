// Save Garage - Copyright (C) 2026 NotHGM - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// The Map builder's 3D view (an ES module, loaded by builder.js with three.js): the ground round the building site,
// drawn from the app's own map data (teleport-map.js, teleport-gamemap.js), and the placed objects as plain shapes at
// their measured sizes. No model of the game is shown or needed. Everything is in the game's own metres, z up, and a
// rotation is turned round y, then x, then z, as the game does it (three's 'ZXY').
//
// createView(host, o) with o.D (loadData), o.G (loadGameMap) and o.on {pick(id or null, add), drag(kind, value, phase),
// moved()}. It returns {set(list, selected, start), look(x, y, z, distance), where(), top(), zoom(f), pan(dx, dy),
// heading(), resize(), dispose()}. drag's kind is 'xy' ([dx, dy] metres), 'z' (metres) or 'turn' (degrees), always from where the drag
// began; phase is 'start', 'move' or 'end'.

import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {groundAt, terrainZ} from './teleport-map.js';
import {drawRegion, PAL_DARK, GM_KIND} from './teleport-gamemap.js';

const PATCH = 640, CELL = 8, TEX = 2048, FAR = 9000;
const BLOCK_H = [7, 15, 27, 44, 70, 105];                // metres each building layer stands, as teleport-gamemap.js
const SKY = 0x131a2b, ACCENT = 0xfd5d62, TURN = 0x46ded6, START = 0xfbd26b;

// the ground's height at x, y: where people can walk, else the terrain, else the sea
export function floorAt(D, x, y) {
  const g = groundAt(D.ground, x, y, 'street');
  if (!g.problem) return g.surface;
  if (g.problem === 'teleport_water') return 0;
  const T = D.world?.terrain, z = T ? terrainZ(T, x, y) : null;
  return z === null ? 0 : Math.max(0, z);
}

// ------------------------------------------------------------------------------------------------------- the shapes
const unit = new THREE.BoxGeometry(1, 1, 1);
let ribs = null;
function ribTexture() {                                   // a container's ribbed sides
  if (ribs) return ribs;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 8;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 8);
  x.fillStyle = '#b9b9b9'; x.fillRect(0, 0, 26, 8);
  x.fillStyle = '#d8d8d8'; x.fillRect(26, 0, 7, 8);
  ribs = new THREE.CanvasTexture(c);
  ribs.wrapS = ribs.wrapT = THREE.RepeatWrapping;
  ribs.colorSpace = THREE.SRGBColorSpace;
  return ribs;
}
const lambert = (colour, more) => new THREE.MeshLambertMaterial({color: colour, ...more});
function box(w, l, h, x, y, z, mat) {                     // a box by its size and the middle of it
  const m = new THREE.Mesh(unit, mat);
  m.scale.set(w, l, h); m.position.set(x, y, z);
  return m;
}
function profile(points, along, mat) {                    // a flat outline (x, z) pulled along y, both ways
  const s = new THREE.Shape(points.map(p => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, {depth: along, bevelEnabled: false});
  g.rotateX(Math.PI / 2); g.translate(0, along / 2, 0);
  return new THREE.Mesh(g, mat);
}
const round = (r, h, mat, n = 20) => { const g = new THREE.CylinderGeometry(r, r, h, n); g.rotateX(Math.PI / 2); return new THREE.Mesh(g, mat); };

// one object of the catalogue: shapes inside its measured box
function objectShape(o) {
  const g = new THREE.Group(), [x0, y0, z0, x1, y1, z1] = o.box, w = x1 - x0, l = y1 - y0, h = z1 - z0;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, mat = lambert(o.colour);
  const put = (m, x = cx, y = cy, z = cz) => { m.position.set(x, y, z); g.add(m); return m; };
  const s = o.shape;
  if (s === 'container') {
    const side = n => { const t = ribTexture().clone(); t.repeat.set(n, 1); return lambert(o.colour, {map: t}); };
    const long = side(Math.round(l / 0.28)), short = side(Math.round(w / 0.28)), flat = lambert(o.colour);
    const m = new THREE.Mesh(unit, [long, long, short, short, flat, flat]);
    m.geometry = unit.clone();
    // the long sides' ribs stand up: their texture runs along y
    const uv = m.geometry.attributes.uv, p = m.geometry.attributes.position;
    for (let i = 0; i < 8; i++) uv.setXY(i, p.getY(i) + 0.5, p.getZ(i) + 0.5);
    for (let i = 8; i < 16; i++) uv.setXY(i, p.getX(i) + 0.5, p.getZ(i) + 0.5);
    m.scale.set(w, l, h); put(m);
  } else if (s === 'ramp') {                              // up to the north
    const m = profile([[y0, z0], [y1, z0], [y1, z1 - 0.1], [y1 - 0.25 * l * 0.2, z1 - 0.1], [y0, z0 + 0.12]], w, mat);
    m.rotation.z = Math.PI / 2;                          // the outline's x is the object's y
    m.position.set(cx, 0, 0); g.add(m);
  } else if (s === 'steps') {                             // up to the west
    const n = Math.max(4, Math.round(h / 0.6)), rail = Math.min(1, h * 0.3), rise = h - rail;
    for (let i = 0; i < n; i++) g.add(box(w / n, l, 0.12, x1 - (i + 0.5) * w / n, cy, z0 + (i + 1) * rise / n, mat));
    for (const y of [y0 + 0.05, y1 - 0.05]) {
      const m = box(Math.hypot(w, rise), 0.06, 0.06, cx, y, z0 + rise / 2 + rail, mat);
      m.rotation.y = Math.atan2(rise, w); g.add(m);
    }
  } else if (s === 'rail') {
    if (w >= l) { const m = profile([[y0, z0], [y1, z0], [cy + l * 0.18, z1], [cy - l * 0.18, z1]], w, mat); m.rotation.z = Math.PI / 2; m.position.set(cx, 0, 0); g.add(m); }
    else { const m = profile([[x0, z0], [x1, z0], [cx + w * 0.18, z1], [cx - w * 0.18, z1]], l, mat); m.position.set(0, cy, 0); g.add(m); }
  } else if (s === 'disc' || s === 'cyl') {
    const m = round(0.5, 1, mat, 28); m.scale.set(w, l, h); put(m);
  } else if (s === 'cone') {
    const c = new THREE.ConeGeometry(0.36, 1, 18); c.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(c, mat); m.scale.set(w, l, h * 0.95); put(m);
    g.add(box(w, l, h * 0.05, cx, cy, z0 + h * 0.025, mat));
  } else if (s === 'ball') {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), mat); m.scale.set(w, l, h); put(m);
  } else if (s === 'arch') {
    const leg = w * 0.12, out = new THREE.Shape();
    out.moveTo(-w / 2, 0); out.absellipse(0, 0, w / 2, h, Math.PI, 0, true); out.lineTo(w / 2 - leg, 0);
    out.absellipse(0, 0, w / 2 - leg, h - leg, 0, Math.PI, false); out.lineTo(-w / 2, 0);
    const e = new THREE.ExtrudeGeometry(out, {depth: l, bevelEnabled: false, curveSegments: 24});
    e.rotateX(Math.PI / 2); e.translate(0, l / 2, 0);
    put(new THREE.Mesh(e, mat), cx, cy, z0);
  } else if (s === 'tent') {
    const roof = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1); roof.rotateY(Math.PI / 4); roof.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(roof, mat); m.scale.set(w, l, h * 0.42); put(m, cx, cy, z1 - h * 0.21);
    const post = lambert(0x8a8f98);
    for (const [a, b] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) g.add(box(0.08, 0.08, h * 0.6, a + Math.sign(cx - a) * 0.1, b + Math.sign(cy - b) * 0.1, z0 + h * 0.3, post));
  } else if (s === 'pole') {
    const m = round(Math.min(0.12, w / 3), h, lambert(0x8a8f98), 10); put(m, Math.abs(x0) < Math.abs(x1) ? x0 + 0.2 : Math.min(Math.max(0, x0), x1), Math.min(Math.max(0, y0), y1));
    g.add(box(w, l, Math.min(0.5, h * 0.1), cx, cy, z1 - Math.min(0.25, h * 0.05), mat));
  } else if (s === 'raft') {
    g.add(box(w, l, h * 0.12, cx, cy, z0 + h * 0.06, lambert(0x6d747d)));
    g.add(box(w * 0.92, l * 0.08, h * 0.8, cx, cy, z0 + h * 0.58, mat));
  } else {
    g.add(box(w, l, h, cx, cy, cz, mat));
  }
  return g;
}

// a vehicle, by its kind: a plain model of about the right size, its front to the north
export const VEHICLE_BOX = {car: [-0.98, -2.35, -0.55, 0.98, 2.35, 0.85], truck: [-1.3, -4.2, -0.9, 1.3, 4.2, 2.3], bike: [-0.38, -1.1, -0.5, 0.38, 1.1, 0.7],
  boat: [-1.5, -4.2, -0.8, 1.5, 4.2, 1.2], heli: [-1.3, -5.6, -1.1, 1.3, 3.6, 2.1], plane: [-6.5, -5, -1.2, 6.5, 5, 2], trailer: [-1.2, -4, -0.9, 1.2, 4, 2.4]};
function vehicleShape(kind) {
  const g = new THREE.Group(), [x0, y0, z0, x1, y1, z1] = VEHICLE_BOX[kind] || VEHICLE_BOX.car;
  const w = x1 - x0, l = y1 - y0, h = z1 - z0, paint = lambert(0xe9e4da), glass = lambert(0x26303f), dark = lambert(0x1a1d23), nose = lambert(0xfbd26b);
  const wheel = (x, y, r, t = 0.22) => { const c = new THREE.CylinderGeometry(r, r, t, 16); c.rotateZ(Math.PI / 2); const m = new THREE.Mesh(c, dark); m.position.set(x, y, z0 + r); g.add(m); };
  if (kind === 'heli') {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), paint); m.scale.set(w, l * 0.5, h * 0.62); m.position.set(0, y1 - l * 0.25, z0 + h * 0.42); g.add(m);
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), glass); f.scale.set(w * 0.86, l * 0.25, h * 0.5); f.position.set(0, y1 - l * 0.13, z0 + h * 0.44); g.add(f);
    g.add(box(0.28, l * 0.55, 0.28, 0, y0 + l * 0.27, z0 + h * 0.55, paint), box(0.08, 0.7, 1, 0, y0 + 0.35, z0 + h * 0.72, paint));
    g.add(box(0.16, 0.16, 0.5, 0, y1 - l * 0.27, z1 - 0.25, dark), box(0.22, 10, 0.05, 0, y1 - l * 0.27, z1, dark), box(10, 0.22, 0.05, 0, y1 - l * 0.27, z1, dark));
    for (const x of [-0.95, 0.95]) g.add(box(0.1, l * 0.35, 0.08, x, y1 - l * 0.26, z0 + 0.04, dark));
  } else if (kind === 'plane') {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12), paint); m.scale.set(1.5, l, h * 0.6); m.position.set(0, 0, z0 + h * 0.45); g.add(m);
    g.add(box(w, 1.5, 0.14, 0, 0.6, z0 + h * 0.55, paint), box(4, 0.9, 0.1, 0, y0 + 0.5, z0 + h * 0.6, paint), box(0.12, 1, 1.4, 0, y0 + 0.5, z1 - 0.7, paint), box(1, 0.9, 0.5, 0, y1 - 1.7, z0 + h * 0.68, glass));
    wheel(-1, 0.4, 0.3); wheel(1, 0.4, 0.3); wheel(0, y1 - 1, 0.25);
  } else if (kind === 'boat') {
    const s = new THREE.Shape(); s.moveTo(x0, y0); s.lineTo(x1, y0); s.lineTo(x1, y1 * 0.35); s.quadraticCurveTo(x1 * 0.8, y1 * 0.85, 0, y1); s.quadraticCurveTo(x0 * 0.8, y1 * 0.85, x0, y1 * 0.35); s.closePath();
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, {depth: h * 0.55, bevelEnabled: false}), paint); m.position.z = z0; g.add(m);
    g.add(box(w * 0.7, l * 0.26, h * 0.4, 0, -l * 0.02, z0 + h * 0.74, glass));
  } else if (kind === 'bike') {
    wheel(0, y0 + 0.33, 0.33, 0.14); wheel(0, y1 - 0.33, 0.33, 0.14);
    g.add(box(0.26, l * 0.56, 0.34, 0, 0, z0 + 0.62, paint), box(0.22, 0.6, 0.12, 0, -0.35, z0 + 0.86, dark), box(w, 0.06, 0.06, 0, y1 - 0.55, z1 - 0.05, dark));
  } else {
    const r = kind === 'car' ? 0.33 : 0.48, belly = r * 0.7, cab = kind === 'car' ? 0.5 : 0;
    if (kind === 'car') {
      g.add(box(w, l, h * 0.42, 0, 0, z0 + belly + h * 0.21, paint));
      const roof = profile([[-l * 0.36, 0], [l * 0.2, 0], [l * 0.06, h * cab * 0.75], [-l * 0.24, h * cab * 0.75]], w * 0.84, glass);
      roof.rotation.z = Math.PI / 2; roof.position.z = z0 + belly + h * 0.42; g.add(roof);
      g.add(box(w * 0.8, 0.05, 0.1, 0, y1 + 0.01, z0 + belly + h * 0.24, nose));
    } else {
      const front = kind === 'truck' ? l * 0.24 : 0;
      g.add(box(w, l - front - 0.1, h - belly, 0, -front / 2, z0 + belly + (h - belly) / 2, paint));
      if (front) g.add(box(w * 0.96, front, (h - belly) * 0.78, 0, y1 - front / 2, z0 + belly + (h - belly) * 0.39, glass), box(w * 0.8, 0.05, 0.16, 0, y1 + 0.01, z0 + belly + 0.35, nose));
    }
    for (const x of [x0 + 0.1, x1 - 0.1]) for (const y of [y0 + l * 0.2, y1 - l * 0.2]) wheel(x, y, r);
  }
  return g;
}

export const boxOf = (thing) => thing.box || VEHICLE_BOX[thing.kind] || VEHICLE_BOX.car;

// ------------------------------------------------------------------------------------------------------------ the view
export async function createView(host, o) {
  const {D, G} = o;
  const renderer = new THREE.WebGLRenderer({antialias: true, powerPreference: 'low-power', preserveDrawingBuffer: !!o.keepFrame});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.className = 'mb-canvas';
  host.append(canvas);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 900, 4200);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.3, 6000);
  camera.up.set(0, 0, 1);
  scene.add(new THREE.HemisphereLight(0xe6edff, 0x4d566a, 3.1));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {left: -140, right: 140, top: 140, bottom: -140, near: 1, far: 900});
  sun.shadow.normalBias = 0.12;
  scene.add(sun, sun.target);

  const controls = new OrbitControls(camera, canvas);
  controls.screenSpacePanning = false;
  controls.zoomToCursor = true;
  controls.minDistance = 4; controls.maxDistance = 1500;
  controls.maxPolarAngle = Math.PI * 0.62;               // from a little below, to look at a deck's underside
  controls.mouseButtons = {LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN};
  controls.touches = {ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN};

  let frame = 0, gone = false, w = 1, h = 1;
  const request = () => { if (!frame && !gone) frame = requestAnimationFrame(draw); };
  const things = new Map();                              // id -> {root, key, item}
  const pieces = new THREE.Group(), gizmo = new THREE.Group(), marks = new THREE.Group();
  scene.add(pieces, gizmo, marks);

  // ---- the ground: a sharp square round the camera's target, and a wide coarse one under it
  let patch = null, wide = null;
  const maxTex = Math.min(renderer.capabilities.maxTextureSize, TEX);
  function drop(m) { if (!m) return; scene.remove(m); m.traverse(x => { x.geometry?.dispose?.(); x.material?.map?.dispose?.(); x.material?.dispose?.(); }); }
  function groundMesh(cx, cy, size, tex, step, flat) {
    const c = document.createElement('canvas');
    c.width = c.height = tex;
    drawRegion(c.getContext('2d'), G, cx - size / 2, cy + size / 2, size / tex, tex, tex, 1, {pal: PAL_DARK, blocks: false});
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const n = flat === undefined ? Math.round(size / step) : 1, g = new THREE.PlaneGeometry(size, size, n, n);
    if (flat === undefined) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, floorAt(D, cx + p.getX(i), cy + p.getY(i)));
      g.computeVertexNormals();
    }
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({map: t}));
    m.position.set(cx, cy, flat ?? 0);
    m.receiveShadow = true;
    return m;
  }
  function blocks(cx, cy) {                               // the buildings round here, as grey blocks
    const q = PATCH / 2, P = [], I = [];
    let v = 0;
    for (const L of G.layers) {
      if (L.kind < GM_KIND.building) continue;
      const top = BLOCK_H[L.kind - GM_KIND.building] || 7;
      for (const c of L.chunks) {
        if (c.box[0] > cx + q || c.box[2] < cx - q || c.box[1] > cy + q || c.box[3] < cy - q) continue;
        for (const rings of c.shapes) {
          const a = rings[0];
          let mx = 0, my = 0;
          for (let j = 0; j < a.length; j += 2) { mx += a[j]; my += a[j + 1]; }
          mx /= a.length / 2; my /= a.length / 2;
          if (Math.abs(mx - cx) > q || Math.abs(my - cy) > q) continue;
          const z = floorAt(D, mx, my), rs = rings.map(r => { const out = []; for (let j = 0; j < r.length; j += 2) out.push(new THREE.Vector2(r[j], r[j + 1])); return out; });
          const tris = THREE.ShapeUtils.triangulateShape(rs[0], rs.slice(1)), all = rs.flat(), b0 = v;
          for (const p of all) { P.push(p.x - cx, p.y - cy, z + top); v++; }
          for (const [i, j, k] of tris) I.push(b0 + i, b0 + j, b0 + k);
          for (const r of rs) for (let j = 0; j < r.length; j++) {
            const p = r[j], s = r[(j + 1) % r.length];
            P.push(p.x - cx, p.y - cy, z - 2, s.x - cx, s.y - cy, z - 2, s.x - cx, s.y - cy, z + top, p.x - cx, p.y - cy, z + top);
            I.push(v, v + 1, v + 2, v, v + 2, v + 3); v += 4;
          }
        }
      }
    }
    if (!I.length) return null;
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    g = g.toNonIndexed(); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({color: 0x46516a, side: THREE.DoubleSide, transparent: true, opacity: 0.86}));
    m.position.set(cx, cy, 0);
    return m;
  }
  function ground() {
    const t = controls.target, sx = Math.round(t.x / 64) * 64, sy = Math.round(t.y / 64) * 64;
    if (!patch || Math.hypot(patch.position.x - t.x, patch.position.y - t.y) > 130) {
      drop(patch); drop(patch?.blocks);
      patch = groundMesh(sx, sy, PATCH, maxTex, CELL);
      scene.add(patch);
      patch.blocks = blocks(sx, sy);
      if (patch.blocks) scene.add(patch.blocks);
    }
    if (!wide || Math.hypot(wide.position.x - t.x, wide.position.y - t.y) > 1500) {
      drop(wide);
      wide = groundMesh(sx, sy, FAR, 1024, 0, -2);
      scene.add(wide);
    }
  }

  // ---- the placed things
  const colourOf = (root, on) => root.traverse(m => {
    for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) x.emissive?.set(on ? 0x5a1c22 : 0);
  });
  function make(it) {
    const root = new THREE.Group(), body = it.start ? personShape() : it.thing.box ? objectShape(it.thing) : vehicleShape(it.thing.kind);
    body.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.userData.id = it.id; } });
    root.add(body);
    const [x0, y0, z0, x1, y1, z1] = it.start ? [-0.4, -0.4, 0, 0.4, 0.4, 1.9] : boxOf(it.thing);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(unit), new THREE.LineBasicMaterial({color: ACCENT, depthTest: false}));
    e.scale.set(x1 - x0 + 0.06, y1 - y0 + 0.06, z1 - z0 + 0.06);
    e.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    e.renderOrder = 5; e.visible = false;
    root.add(e);
    root.rotation.order = 'ZXY';
    pieces.add(root);
    return {root, body, edge: e, key: it.key};
  }
  function personShape() {
    const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({color: START, emissive: 0x3a2c08});
    const c = new THREE.CapsuleGeometry(0.28, 0.95, 6, 14); c.rotateX(Math.PI / 2);
    const b = new THREE.Mesh(c, m); b.position.z = 0.78; g.add(b);
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), m); hd.position.z = 1.68; g.add(hd);
    const r = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.95, 36), new THREE.MeshBasicMaterial({color: START, side: THREE.DoubleSide, transparent: true, opacity: 0.8}));
    r.position.z = 0.04; g.add(r);
    return g;
  }
  function erase(t) { pieces.remove(t.root); t.root.traverse(x => { if (x.geometry && x.geometry !== unit) x.geometry.dispose(); for (const m of Array.isArray(x.material) ? x.material : x.material ? [x.material] : []) { if (m.map) m.map.dispose(); m.dispose(); } }); }
  let selected = new Set();
  const rad = Math.PI / 180;
  function set(list, sel) {
    const keep = new Set(list.map(x => x.id));
    for (const [id, t] of things) if (!keep.has(id)) { erase(t); things.delete(id); }
    selected = new Set(sel);
    for (const it of list) {
      let t = things.get(it.id);
      if (t && t.key !== it.key) { erase(t); t = null; }
      if (!t) { t = make(it); things.set(it.id, t); }
      t.root.position.set(...it.p);
      t.root.rotation.set(it.r[0] * rad, it.r[1] * rad, it.r[2] * rad, 'ZXY');
      const on = selected.has(it.id);
      if (t.edge.visible !== on) { t.edge.visible = on; colourOf(t.body, on); }
    }
    placeGizmo();
    request();
  }

  // ---- the handles on what is selected: an arrow for the height, a ring to turn it
  const gm = c => new THREE.MeshBasicMaterial({color: c, depthTest: false, transparent: true, opacity: 0.95});
  const shaft = round(0.035, 1, gm(ACCENT), 10), tip = (() => { const c = new THREE.ConeGeometry(0.13, 0.34, 18); c.rotateX(Math.PI / 2); return new THREE.Mesh(c, gm(ACCENT)); })();
  shaft.position.z = 0.5; tip.position.z = 1.1;
  const grip = round(0.2, 1.4, new THREE.MeshBasicMaterial({visible: false}), 8); grip.position.z = 0.7;
  const arrow = new THREE.Group(); arrow.add(shaft, tip, grip);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.018, 8, 72), gm(TURN)), ringGrip = new THREE.Mesh(new THREE.TorusGeometry(1, 0.085, 6, 48), new THREE.MeshBasicMaterial({visible: false}));
  const turn = new THREE.Group(); turn.add(ring, ringGrip);
  gizmo.add(arrow, turn);
  for (const m of [shaft, tip, ring]) m.renderOrder = 8;
  grip.userData.handle = 'z'; ringGrip.userData.handle = 'turn';
  const centre = new THREE.Vector3(), bounds = new THREE.Box3(), size = new THREE.Vector3();
  let reach = 1;
  function placeGizmo() {
    gizmo.visible = selected.size > 0;
    marks.clear();
    if (!gizmo.visible) return;
    bounds.makeEmpty();
    for (const id of selected) { const t = things.get(id); if (t) { t.root.updateMatrixWorld(true); bounds.expandByObject(t.body); } }
    if (bounds.isEmpty()) { gizmo.visible = false; return; }
    bounds.getCenter(centre); bounds.getSize(size);
    reach = Math.max(1.2, Math.hypot(size.x, size.y) / 2 + 0.6);
    const z = floorAt(D, centre.x, centre.y);             // a line down to the ground, to read the height by
    if (bounds.min.z - z > 0.3) {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(centre.x, centre.y, bounds.min.z), new THREE.Vector3(centre.x, centre.y, z)]);
      const l = new THREE.Line(g, new THREE.LineDashedMaterial({color: ACCENT, dashSize: 1, gapSize: 0.7}));
      l.computeLineDistances(); marks.add(l);
    }
  }
  function sizeGizmo() {
    if (!gizmo.visible) return;
    const k = camera.position.distanceTo(centre) * 0.11;
    arrow.position.set(centre.x, centre.y, bounds.max.z); arrow.scale.setScalar(k);
    turn.position.set(centre.x, centre.y, bounds.min.z + size.z / 2);
    turn.scale.set(Math.max(reach, k), Math.max(reach, k), k);
    turn.visible = ![...selected].every(id => id === 'start');
  }

  // ---- pointing at things
  const ray = new THREE.Raycaster(), at = new THREE.Vector2(), plane = new THREE.Plane(), hitP = new THREE.Vector3();
  function aim(e) {
    const r = canvas.getBoundingClientRect();
    at.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(at, camera);
  }
  const hitThing = () => ray.intersectObjects(pieces.children, true).find(x => x.object.isMesh && x.object.userData.id !== undefined) || null;
  const hitHandle = () => gizmo.visible ? ray.intersectObjects([...(turn.visible ? [ringGrip] : []), grip], false)[0] || null : null;
  let down = null;
  const pointers = new Set();
  canvas.addEventListener('pointerdown', e => {
    pointers.add(e.pointerId);
    if (pointers.size > 1) { if (down?.moved) o.on.drag(down.kind, down.last, 'end'); down = null; controls.enabled = true; return; }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    canvas.focus({preventScroll: true});
    aim(e);
    const hd = hitHandle(), t = hd ? null : hitThing();
    down = {x: e.clientX, y: e.clientY, id: t?.object.userData.id ?? null, add: e.shiftKey || e.ctrlKey || e.metaKey, kind: null, moved: false};
    if (hd) { down.kind = hd.object.userData.handle; down.from = hd.point.clone(); }
    else if (t && selected.has(down.id)) { down.kind = 'xy'; down.from = t.point.clone(); }
    if (down.kind) {
      controls.enabled = false;
      canvas.setPointerCapture?.(e.pointerId);
      down.mid = centre.clone();
      if (down.kind === 'z') plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(camera.position.x - centre.x, camera.position.y - centre.y, 0).normalize(), down.from);
      else plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1), down.kind === 'turn' ? turn.position : down.from);
      if (ray.ray.intersectPlane(plane, hitP)) down.from = hitP.clone();
    }
  }, true);
  canvas.addEventListener('pointermove', e => {
    if (!down?.kind) { if (!down && e.pointerType === 'mouse') { aim(e); canvas.style.cursor = hitHandle() ? 'grab' : hitThing() ? 'pointer' : ''; } return; }
    if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) return;
    aim(e);
    if (!ray.ray.intersectPlane(plane, hitP) || hitP.distanceTo(camera.position) > 3000) return;
    if (!down.moved) { down.moved = true; o.on.drag(down.kind, null, 'start'); }
    let v;
    if (down.kind === 'xy') v = [hitP.x - down.from.x, hitP.y - down.from.y];
    else if (down.kind === 'z') v = hitP.z - down.from.z;
    else {
      const a = Math.atan2(down.from.y - down.mid.y, down.from.x - down.mid.x), b = Math.atan2(hitP.y - down.mid.y, hitP.x - down.mid.x);
      v = ((b - a) / rad + 540) % 360 - 180;
    }
    down.last = v;
    o.on.drag(down.kind, v, 'move');
  });
  const up = e => {
    pointers.delete(e.pointerId);
    const d = down;
    if (!d) return;
    down = null; controls.enabled = true;
    if (d.moved) { o.on.drag(d.kind, d.last, 'end'); return; }
    if (e.type === 'pointerup' && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5 && !(d.kind && d.kind !== 'xy')) o.on.pick(d.id, d.add);
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.tabIndex = 0;

  controls.addEventListener('change', () => { request(); o.on.moved?.(); });
  let settle = 0;
  controls.addEventListener('end', () => { clearTimeout(settle); settle = setTimeout(() => { ground(); request(); }, 60); });

  function draw() {
    frame = 0;
    if (gone) return;
    const t = controls.target;
    sun.target.position.copy(t); sun.position.set(t.x - 130, t.y - 170, t.z + 400);
    sizeGizmo();
    renderer.render(scene, camera);
  }
  function resize() {
    const r = host.getBoundingClientRect();
    w = Math.max(2, Math.round(r.width)); h = Math.max(2, Math.round(r.height));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    request();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); o.on.lost?.(); });

  const api = {
    canvas, set, resize,
    look(x, y, z, d = 45) {
      controls.target.set(x, y, z);
      camera.position.set(x + d * 0.42, y - d * 0.78, z + d * 0.48);
      controls.update(); ground(); request();
    },
    where: () => ({x: controls.target.x, y: controls.target.y, z: controls.target.z}),
    top() {                                                // straight down, north up
      const t = controls.target, d = Math.max(30, camera.position.distanceTo(t));
      camera.position.set(t.x, t.y - 0.01, t.z + d); controls.update(); request();
    },
    zoom(f) { const t = controls.target; camera.position.lerpVectors(t, camera.position, 1 / f); controls.update(); request(); },
    pan(dx, dy) { for (const v of [controls.target, camera.position]) { v.x += dx; v.y += dy; } controls.update(); ground(); request(); },
    distance: () => camera.position.distanceTo(controls.target),
    heading: () => Math.atan2(controls.target.y - camera.position.y, controls.target.x - camera.position.x) / rad - 90,   // the way the camera looks, 0 is north
    frameNow() { draw(); return canvas; },
    screen(x, y, z) { const v = new THREE.Vector3(x, y, z).project(camera), r = canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; },
    handles() { sizeGizmo(); return {z: api.screen(centre.x, centre.y, bounds.max.z + arrow.scale.z * 0.8), turn: api.screen(centre.x + turn.scale.x, centre.y, turn.position.z)}; },
    dispose() { gone = true; ro.disconnect(); cancelAnimationFrame(frame); clearTimeout(settle); controls.dispose(); for (const t of things.values()) erase(t); drop(patch?.blocks); drop(patch); drop(wide); renderer.dispose(); canvas.remove(); },
  };
  resize();
  return api;
}

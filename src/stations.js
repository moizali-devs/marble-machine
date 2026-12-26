// The three stations. Each builder adds meshes to `root` and returns update(tau, time, ball).
// tau is the scroll-driven machine clock; time only feeds the idle movement.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { WALL_Z, SEAT, seat, BIN, COLORS, clamp, smooth } from './config.js';
import { softExtrude, gearShape, cupWheelShape, circle, Track, railGeometry, railSupports } from './geo.js';
import { turtle } from './path.js';

const MOD = 0.2; // gear module: radius = teeth * MOD
const mesh = (g, m, root, o = {}) => {
  const k = new THREE.Mesh(g, m);
  k.castShadow = o.cast ?? true;
  k.receiveShadow = o.receive ?? true;
  root.add(k);
  return k;
};
const axle = new THREE.CylinderGeometry(0.3, 0.3, 1, 28).rotateX(Math.PI / 2);
const cap = new THREE.LatheGeometry(
  [
    [0.5, 0],
    [0.5, 0.12],
    [0.44, 0.24],
    [0.3, 0.32],
    [0, 0.34],
  ].map(([x, y]) => new THREE.Vector2(x, y)),
  36,
).rotateX(Math.PI / 2);

export class Fixtures {
  // every tie, peg and flange on the machine, in three instanced meshes
  constructor() {
    this.ties = [];
    this.pegs = [];
    this.flanges = [];
  }
  build(root, mats) {
    const u = new THREE.TorusGeometry(0.35, 0.075, 10, 16, Math.PI).rotateZ(Math.PI);
    const peg = new THREE.CylinderGeometry(0.11, 0.11, 1, 14).rotateX(Math.PI / 2);
    const fl = new THREE.LatheGeometry(
      [
        [0.33, -0.1],
        [0.33, -0.02],
        [0.3, 0.05],
        [0.2, 0.1],
        [0, 0.1],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      24,
    ).rotateX(Math.PI / 2);
    for (const [g, m, l] of [
      [u, mats.chrome, this.ties],
      [peg, mats.cream, this.pegs],
      [fl, mats.cream, this.flanges],
    ]) {
      if (!l.length) continue;
      const im = new THREE.InstancedMesh(g, m, l.length);
      l.forEach((x, i) => im.setMatrixAt(i, x));
      im.castShadow = im.receiveShadow = true;
      im.frustumCulled = false;
      root.add(im);
    }
  }
}

function gearTrain(root, mats, list) {
  // list: {n, x, y, mat} or {n, on: index, dir: degrees, mat}; meshed gears find their own place and phase
  const gears = [];
  for (const g of list) {
    const r = g.n * MOD,
      o = { ...g, r };
    if (g.on !== undefined) {
      const p = gears[g.on],
        a = (g.dir * Math.PI) / 180;
      o.x = p.x + (p.r + r) * Math.cos(a);
      o.y = p.y + (p.r + r) * Math.sin(a);
      o.phi = a;
    }
    o.z = g.z ?? -2.1;
    o.mesh = mesh(softExtrude(gearShape(g.n, r, 0.46), { depth: 0.9, bevel: 0.13, steps: 4 }), g.mat, root);
    o.mesh.position.set(o.x, o.y, o.z);
    const c = mesh(cap, mats.chrome, root);
    c.position.set(o.x, o.y, o.z + 0.42);
    const ax = mesh(axle, mats.chrome, root);
    ax.position.set(o.x, o.y, (WALL_Z + o.z) / 2 + 0.2);
    ax.scale.set(1, 1, o.z - WALL_Z + 0.4);
    gears.push(o);
  }
  return (angle) => {
    for (const g of gears) {
      g.a = g.on === undefined ? angle : g.phi + Math.PI + (gears[g.on].n * (g.phi - gears[g.on].a) - Math.PI) / g.n;
      g.mesh.rotation.z = g.a;
    }
  };
}

// a cream drop pipe with a rolled lip; the mouth is at y = 0
const pipeGeometry = (h = 14) =>
  new THREE.LatheGeometry(
    [
      [0.98, h],
      [0.98, 0.5],
      [1.0, 0.3],
      [1.2, 0.22],
      [1.27, 0.06],
      [1.2, -0.08],
      [1.0, -0.12],
      [0.88, 0],
      [0.86, 0.3],
      [0.86, h],
    ]
      .reverse()
      .map(([x, y]) => new THREE.Vector2(x, y)),
    56,
  );
const rail = (root, track, mat, fx, o = {}) => {
  const m = mesh(railGeometry(track, o.a, o.b), mat, root);
  railSupports(track, o, fx);
  return m;
};

export function buildIntake(root, P, mats, fx, L) {
  const { F } = P;
  // clear funnel on a cream collar
  const prof = [];
  for (let i = 0; i <= 26; i++) {
    const s = i / 26,
      r = 0.86 + (2.55 - 0.86) * Math.pow(s, 0.8);
    prof.push(new THREE.Vector2(r, -F.depth - 0.35 + (F.depth + 0.62) * Math.pow(s, 1.55)));
  }
  const bowl = mesh(new THREE.LatheGeometry(prof, 72), mats.acrylic('#ff8a3c', 0.42), root, {
    cast: true,
    receive: false,
  });
  bowl.position.set(F.x, F.y, 0);
  bowl.renderOrder = 3;
  const rim = mesh(new THREE.TorusGeometry(2.56, 0.15, 18, 80).rotateX(Math.PI / 2), mats.cream, root);
  rim.position.set(F.x, F.y + 0.28, 0);
  const col = mesh(new THREE.TorusGeometry(0.92, 0.15, 16, 48).rotateX(Math.PI / 2), mats.cream, root);
  col.position.set(F.x, F.y - F.depth - 0.36, 0);
  for (const dx of [-1.2, 1.2]) {
    const g = mesh(axle, mats.cream, root);
    g.scale.set(0.5, 0.5, 1.6);
    g.position.set(F.x + dx, F.y + 0.28, -2.8);
  }
  rail(root, P.tracks.intake, mats.chrome, fx, { from: 0.3 });
  // the pipe the ball fell out of
  const pipe = mesh(pipeGeometry(), mats.cream, root);
  pipe.position.set(P.ox, L.pipeY, 0);
  const turn = gearTrain(root, mats, L.heroGears(P, mats));
  return (tau, time) => turn(time * 0.22 + tau * 0.5);
}

export function buildPlatform(root, P, mats, fx) {
  const { W, tracks, fork, ev } = P;
  const nearWheel = (p) => Math.hypot(p.x - W.x, p.y - W.y) < 3.6;
  rail(root, tracks.entry, mats.cream, fx, { from: 0.4 });
  rail(root, tracks.lower, mats.cream, fx, { skip: nearWheel });
  rail(root, tracks.upper, mats.butter, fx, { from: 2 });

  const wheel = new THREE.Group();
  wheel.position.set(W.x, W.y, 0);
  root.add(wheel);
  const shape = cupWheelShape(6, 3.2, W.R, 0.8);
  mesh(softExtrude(shape, { depth: 0.62, bevel: 0.14, steps: 4 }), mats.butter, wheel).position.z = 0.0;
  const back = mesh(
    softExtrude([{ pts: circle(0, 0, 2.05, 90), holes: [circle(0, 0, 0.4, 32)] }], { depth: 0.5, bevel: 0.14 }),
    mats.maple,
    wheel,
  );
  back.position.z = 0.36;
  const hub = mesh(cap, mats.chrome, wheel);
  hub.position.z = 0.6;
  hub.scale.set(1.35, 1.35, 1.2);
  const stud = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 18, 12).scale(1, 1, 0.6), mats.chrome, 6);
  const mm = new THREE.Matrix4();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    stud.setMatrixAt(i, mm.makeTranslation(Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0.62));
  }
  stud.castShadow = true;
  wheel.add(stud);
  const ax = mesh(axle, mats.chrome, root);
  ax.position.set(W.x, W.y, WALL_Z / 2 - 0.1);
  ax.scale.set(1.1, 1.1, -WALL_Z);

  // switch blade between the tubes at the fork, with a big lever on its axle
  const sw = new THREE.Group();
  sw.position.set(fork.x, fork.y - SEAT, 0);
  root.add(sw);
  const blade = mesh(new RoundedBoxGeometry(1.7, 0.17, 0.36, 4, 0.08), mats.pink, sw);
  blade.position.set(0.8, -0.08, 0);
  const lever = mesh(
    softExtrude([{ pts: capsule(0, 0, 0, 1.7, 0.3, 0.2) }], { depth: 0.3, bevel: 0.1 }),
    mats.pink,
    sw,
  );
  lever.position.z = 0.78;
  const knob = mesh(new THREE.SphereGeometry(0.36, 28, 20), mats.cream, sw);
  knob.position.set(0, -1.75, 0.78);
  lever.rotation.z = Math.PI;
  const pin = mesh(axle, mats.cream, sw);
  pin.scale.set(0.45, 0.45, 2.2);

  const turn = gearTrain(root, mats, [
    { n: 19, x: W.x + 6.0, y: W.y + 4.3, mat: mats.pink, z: -2.35 },
    { n: 11, on: 0, dir: 172, mat: mats.mint, z: -2.35 },
    { n: 13, on: 0, dir: -52, mat: mats.orange, z: -2.35 },
  ]);
  return (tau, time) => {
    wheel.rotation.z = W.a0 - W.w * (tau - W.t0);
    const k = smooth(ev.fork + 0.1, ev.fork + 0.32, tau);
    sw.rotation.z = ((-24 + 26 * k) * Math.PI) / 180;
    turn(time * 0.2 + tau * 0.35);
  };
}
function capsule(x, y, y0, y1, r0, r1) {
  const p = [];
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI + (i / 16) * Math.PI;
    p.push([x + r0 * Math.cos(a), y + y0 + r0 * Math.sin(a)]);
  }
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI;
    p.push([x + r1 * Math.cos(a), y + y1 + r1 * Math.sin(a)]);
  }
  return p;
}

export function buildDatabank(root, P, mats, fx) {
  const { D, tracks } = P,
    mid = (D.bins[0] + D.bins[3]) / 2,
    wide = BIN.w * 4 + 0.5;
  rail(root, tracks.catch2, mats.cream, fx, { to: tracks.catch2.length - 2.2 });
  const sorter = D.track;
  rail(root, sorter, mats.cream, fx, { a: 0, b: sorter.length, tie: 1.95, peg: 2 });
  const H = BIN.h,
    z = BIN.z,
    cy = D.floor + H / 2;
  // maple uprights, shelf and coloured fronts
  const up = new RoundedBoxGeometry(0.4, H + 0.35, BIN.depth + 0.3, 5, 0.16);
  {
    const uv = up.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 0.9, uv.getX(i) * 0.12);
  }
  for (let i = 0; i <= 4; i++) mesh(up, mats.maple, root).position.set(D.bins[0] + BIN.w * (0.5 - i), cy + 0.12, z);
  const shelf = new RoundedBoxGeometry(wide + 0.5, 0.5, BIN.depth + 0.6, 5, 0.18);
  {
    const uv = shelf.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.6, uv.getY(i) * 0.1);
  }
  mesh(shelf, mats.maple, root).position.set(mid, D.floor - 0.1, z);
  const fm = [mats.butter, mats.cobalt, mats.cream, mats.mint];
  const lip = new RoundedBoxGeometry(BIN.inner - 0.02, 1.05, 0.24, 5, 0.1),
    backG = new RoundedBoxGeometry(BIN.inner + 0.1, H - 0.1, 0.18, 3, 0.07);
  const glass = mats.acrylic('#ffffff', 0.13),
    pane = new RoundedBoxGeometry(BIN.inner - 0.02, 1.0, 0.1, 3, 0.05);
  D.bins.forEach((x, i) => {
    mesh(lip, fm[i], root).position.set(x, D.floor + 0.62, z + BIN.depth / 2 + 0.02);
    mesh(backG, fm[i], root).position.set(x, cy, z - BIN.depth / 2 - 0.02);
    const p = mesh(pane, glass, root, { cast: false, receive: false });
    p.position.set(x, D.floor + 1.62, z + BIN.depth / 2 + 0.02);
    p.renderOrder = 4;
  });
  // paddles hang from a chrome bar behind the rail and swing forward to tip a ball into its bin
  const barY = D.S.y + 1.55,
    barZ = -2.45;
  const bar = mesh(new THREE.CylinderGeometry(0.13, 0.13, BIN.w * 3 + 3.6, 20).rotateZ(Math.PI / 2), mats.chrome, root);
  bar.position.set(mid + 1.0, barY, barZ);
  for (const s of [-1, 1]) {
    const e = mesh(new THREE.SphereGeometry(0.27, 24, 16), mats.cream, root);
    e.position.set(mid + 1.0 + s * (BIN.w * 1.5 + 1.8), barY, barZ);
  }
  for (let i = 0; i < 3; i++) {
    const g = mesh(axle, mats.cream, root);
    g.scale.set(0.5, 0.5, barZ - WALL_Z);
    g.position.set(mid + 1.0 + (i - 1) * BIN.w, barY, (barZ + WALL_Z) / 2);
  }
  const padG = softExtrude([{ pts: capsule(0, 0, -1.55, 0, 0.62, 0.3), holes: [] }], {
    depth: 0.42,
    bevel: 0.14,
    steps: 4,
  });
  const kick = D.bins.map((x, i) => {
    const g = new THREE.Group();
    mesh(padG, fm[i], g);
    const c = mesh(cap, mats.chrome, g);
    c.position.z = 0.14;
    c.scale.set(0.42, 0.42, 0.5);
    g.position.set(x + 1.0, barY, barZ);
    root.add(g);
    return g;
  });
  const turn = gearTrain(root, mats, [
    { n: 17, x: D.bins[0] + 3.0, y: D.S.y + 5.6, mat: mats.cobalt, z: -2.5 },
    { n: 9, on: 0, dir: 190, mat: mats.butter, z: -2.5 },
  ]);
  return (tau, time) => {
    turn(time * 0.2 + tau * 0.4);
    kick.forEach((k, i) => {
      let o = 0;
      for (const t of D.kicks[i]) o = Math.max(o, 1 - Math.abs(tau - t - 0.02) / 0.13);
      k.rotation.x = -0.42 * smooth(0, 1, o);
    });
  };
}

// Every ball that is not the red one, in two instanced meshes (settled ones never move).
export function buildCrowd(root, P, mats, fx) {
  const { D, ev, W } = P,
    r = 0.43,
    rf = 0.56,
    dy = SEAT - seat(r),
    dyf = SEAT - seat(rf);
  const pal = [COLORS.butter, COLORS.cobalt, COLORS.cream, COLORS.mint].map((c) => new THREE.Color(c));
  let seed = 11;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const slots = D.bins.map((bx, b) => {
    const out = [],
      rows = b === D.HOME ? D.redRow : [6, 5, 0, 6][b];
    for (let row = 0; row < rows; row++) {
      const n = row % 2 ? 3 : 4,
        a = [];
      for (let c = 0; c < n; c++)
        for (const s of [-1, 1])
          a.push([
            bx + (c - (n - 1) / 2) * 0.872 + (rnd() - 0.5) * 0.05,
            D.floor + 0.15 + r + row * 0.75 + rnd() * 0.05,
            BIN.z + s * 0.45 + (rnd() - 0.5) * 0.06,
          ]);
      a.sort(() => rnd() - 0.5);
      out.push(...a);
    }
    return out;
  });
  const TRAIN = 44,
    order = [0, 3, 1, 0, 2, 3, 0, 1, 3, 0, 1, 3],
    train = [];
  for (let j = 0; j < TRAIN; j++) {
    const b = order[j % order.length],
      off = 1.55 + 0.95 * j,
      kx = D.bins[b] + 1.0;
    train.push({ b, off, kx, t: D.t0 + (D.S.x - off - kx) / D.vs });
  }
  D.kicks = D.bins.map((_, b) => train.filter((t) => t.b === b).map((t) => t.t));
  D.kicks[D.HOME].push(ev.kick);
  const need = D.bins.map((_, b) => train.filter((t) => t.b === b).length),
    pre = slots.map((s, b) => Math.max(0, s.length - need[b]));
  [...train]
    .sort((a, b) => a.t - b.t)
    .forEach((t) => {
      t.to = slots[t.b][pre[t.b]++];
    });
  const still = [];
  slots.forEach((s, b) => s.slice(0, Math.max(0, s.length - need[b])).forEach((p) => still.push([p, b])));

  const sg = new THREE.SphereGeometry(1, 24, 16),
    m4 = new THREE.Matrix4();
  const fixed = new THREE.InstancedMesh(sg, mats.small, still.length);
  still.forEach(([p, b], i) => {
    fixed.setMatrixAt(i, m4.makeScale(r, r, r).setPosition(...p));
    fixed.setColorAt(i, pal[b]);
  });

  // followers: drop out of a second pipe, fall in behind the red ball, ride the wheel, get switched onto the upper line
  const N = 6,
    gap = Math.PI / 3 / W.w,
    ent = P.segs.find((s) => s.rail === 'entry'),
    et = P.tracks.entry;
  const js = et.length - 4.2,
    acc = (ent.v1 ** 2 - ent.v0 ** 2) / (2 * et.length),
    tj = ent.t0 + (Math.sqrt(ent.v0 ** 2 + 2 * acc * js) - ent.v0) / acc;
  const jp = et.at(js, new THREE.Vector3()),
    mouth = jp.y + 3.6;
  const pipe = mesh(pipeGeometry(1.7), mats.butter, root);
  pipe.position.set(jp.x, mouth, 0);
  // it bends back and disappears into the wall
  const el = mesh(new THREE.TorusGeometry(1.7, 0.98, 24, 28, Math.PI / 2).rotateY(-Math.PI / 2), mats.butter, root);
  el.position.set(jp.x, mouth + 1.7, -1.7);
  const collar = mesh(new THREE.TorusGeometry(1.08, 0.2, 14, 48), mats.cream, root);
  collar.position.set(jp.x, mouth + 3.4, WALL_Z + 0.12);
  const st = mesh(new THREE.CylinderGeometry(0.98, 0.98, 1.8, 40).rotateX(Math.PI / 2), mats.butter, root);
  st.position.set(jp.x, mouth + 3.4, -2.55);
  // idle line: a second track behind, always running
  const idle = new Track(
    turtle(W.x + 16, W.y - 1.2, 176, -2.2)
      .line(11)
      .arc(3, 4)
      .line(27).pts,
    -1,
  );
  rail(root, idle, mats.cream, fx, { tie: 1.8 });
  const IDLE = 16;
  const total = TRAIN + N + IDLE,
    move = new THREE.InstancedMesh(sg, mats.small, total);
  const fc = [COLORS.cream, COLORS.butter, COLORS.mint, COLORS.pink, COLORS.cream, COLORS.orange].map(
    (c) => new THREE.Color(c),
  );
  train.forEach((t, i) => move.setColorAt(i, pal[t.b]));
  for (let i = 0; i < N; i++) move.setColorAt(TRAIN + i, fc[i]);
  for (let i = 0; i < IDLE; i++) move.setColorAt(TRAIN + N + i, fc[(i * 5 + 1) % 6]);
  for (const m of [fixed, move]) {
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    root.add(m);
  }
  move.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const p = new THREE.Vector3(),
    u = new THREE.Vector3();
  const put = (i, rad) => move.setMatrixAt(i, m4.makeScale(rad, rad, rad).setPosition(p));
  let filled = 0;
  const update = (tau, time) => {
    filled = 0;
    train.forEach((t, i) => {
      const x = D.S.x - D.vs * (tau - D.t0) - t.off;
      let rad = r;
      if (tau < t.t) {
        p.set(x, D.S.y - dy, D.z);
        if (x > D.S.x + 24) rad = 0;
      } else {
        const vy = 3.6,
          y0 = D.S.y - dy,
          T = (vy + Math.sqrt(vy * vy + 60 * (y0 - t.to[1]))) / 30,
          k = clamp((tau - t.t) / T),
          s = k * T;
        p.set(t.kx + (t.to[0] - t.kx) * k, k < 1 ? y0 + vy * s - 15 * s * s : t.to[1], D.z + (t.to[2] - D.z) * k);
        if (k >= 1) filled++;
      }
      put(i, rad);
    });
    for (let k = 0; k < N; k++) {
      const t = tau - gap * (k + 1);
      let rad = rf;
      if (t < tj) {
        const w = tj - t,
          fall = Math.max(0, 0.52 - w);
        p.set(jp.x - 7 * 0.12 * Math.max(0, 1 - w / 0.12), 0, 0);
        p.y = jp.y + 15 * 0.52 * 0.52 - 15 * fall * fall;
        u.set(0, 1, 0);
        if (w > 0.7) rad = 0;
      } else if (t < ev.fork) P.evalAt(t, p, u);
      else {
        const s = 8 * (t - ev.fork);
        if (s > P.tracks.upper.length) rad = 0;
        P.tracks.upper.at(Math.min(s, P.tracks.upper.length), p, u);
      }
      p.addScaledVector(u, -dyf);
      put(TRAIN + k, rad);
    }
    for (let k = 0; k < IDLE; k++) {
      const s = (time * 1.9 + (k * idle.length) / IDLE) % idle.length;
      idle.at(s, p, u);
      p.addScaledVector(u, -dy);
      put(TRAIN + N + k, r * smooth(0, 0.6, s) * smooth(0, 0.6, idle.length - s));
    }
    move.instanceMatrix.needsUpdate = true;
  };
  return {
    update,
    get filled() {
      return filled / TRAIN;
    },
    TRAIN,
  };
}

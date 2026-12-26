// The whole run of the red ball, worked out once: free fall under one gravity, constant acceleration on
// rails, contact springs on the letters. evalAt(tau) is a pure function, so scrolling back replays it exactly.
import * as THREE from 'three';
import { R, G, SEAT, GAUGE, BIN, clamp } from './config.js';
import { Track } from './geo.js';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const RAD = Math.PI / 180;

// Turtle: lay out a rail by heading, lines and arcs, then hand the points to a Catmull-Rom track.
export function turtle(x, y, heading, z = 0) {
  const pts = [[x, y, z]];
  let a = heading;
  const api = {
    line(len, z1 = z) {
      const n = Math.max(1, Math.round(len / 0.6)),
        z0 = z;
      for (let i = 1; i <= n; i++) {
        x += (Math.cos(a * RAD) * len) / n;
        y += (Math.sin(a * RAD) * len) / n;
        const t = i / n;
        pts.push([x, y, z0 + (z1 - z0) * t * t * (3 - 2 * t)]);
      }
      z = z1;
      return api;
    },
    arc(r, sweep, z1 = z) {
      const n = Math.max(2, Math.ceil(Math.abs(sweep) / 14)),
        st = sweep / n,
        ch = 2 * r * Math.sin((Math.abs(st) * RAD) / 2),
        z0 = z;
      for (let i = 1; i <= n; i++) {
        a += st / 2;
        x += Math.cos(a * RAD) * ch;
        y += Math.sin(a * RAD) * ch;
        a += st / 2;
        const t = i / n;
        pts.push([x, y, z0 + (z1 - z0) * t * t * (3 - 2 * t)]);
      }
      z = z1;
      return api;
    },
    pts,
    get pos() {
      return V(x, y, z);
    },
    get a() {
      return a;
    },
  };
  return api;
}

export function buildPath(L, row1, row2) {
  const segs = [],
    ev = {},
    tracks = {};
  let T = 0;
  const push = (dur, fn, o = {}) => {
    segs.push({ t0: T, dur, fn, ...o });
    T += dur;
    return segs.at(-1);
  };
  const mark = (k) => {
    ev[k] = T;
  };
  const UP = V(0, 1);

  const air = (a, v, dur, o) =>
    push(dur, (t, p) => p.set(a.x + v.x * t, a.y + v.y * t - 0.5 * G * t * t, a.z + v.z * t), { air: true, ...o });
  // rail with constant acceleration from v0 to v1
  const roll = (name, track, v0, v1, len = track.length) => {
    tracks[name] = track;
    const dur = (2 * len) / (v0 + v1),
      acc = (v1 - v0) / dur;
    return push(dur, (t, p, u) => track.at(v0 * t + 0.5 * acc * t * t, p, u), { rail: name, v0, v1 });
  };

  // ---- 1. intake: hop along "Moiz" ----
  const [, o, iL, zL] = row1.items;
  for (const it of [...row1.items, ...row2.items]) {
    it.dent = it.ch === 'i' ? 0.12 : 0.62;
    it.K = it.H * 0.32 + it.dent;
    it.hits = [];
  }
  const REST = 0.8;
  o.c = REST;
  row1.layout();
  const ox = o.cx;
  o.c = 0;
  row1.layout();
  const topY = (it, c) => row1.top(it) + R - it.K * c - 0.02;
  const contact = (it, x, dx, c, dur) => {
    it.hits.push({ t0: T, dur, c });
    return push(dur, (t, p) => p.set(x + dx * t, topY(it, c(t)), 0), { contact: true });
  };
  const herm = (t, d, a, va, b, vb) => {
    const s = t / d,
      s2 = s * s,
      s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * a + (s3 - 2 * s2 + s) * d * va + (3 * s2 - 2 * s3) * b + (s3 - s2) * d * vb;
  };
  const hopV = (it, from, to, x0, x1, apex) => {
    const vy = Math.sqrt(2 * G * (apex - from)),
      d = vy / G + Math.sqrt((2 * (apex - to)) / G);
    return { vy, d, vx: (x1 - x0) / d, vin: G * (d - vy / G) };
  };

  mark('rest');
  push(0.45, (t, p) => p.set(ox, topY(o, REST), 0), { contact: true });
  o.hits.push({ t0: 0, dur: 0.45, c: () => REST });
  const yo = topY(o, 0),
    yi = row1.top(iL) + R - 0.02,
    yz = topY(zL, 0);
  const h1 = hopV(o, yo, yi, ox, iL.cx, yi + L.hop);
  contact(
    o,
    ox,
    0,
    (t) => (t < 0.22 ? herm(t, 0.22, REST, 0, 1.05, 0) : herm(t - 0.22, 0.2, 1.05, 0, 0, -h1.vy / o.K)),
    0.42,
  );
  air(V(ox, yo), V(h1.vx, h1.vy), h1.d);
  mark('i');
  const h2 = hopV(iL, yi, yz, iL.cx, zL.cx, yi + L.hop);
  const spring = (vi, vo, K, d) => {
    const A = (vi * d) / (Math.PI * K);
    return (t) => A * Math.sin((Math.PI * t) / d) * (1 + ((vo / vi - 1) * t) / d);
  };
  contact(iL, iL.cx, 0, spring(h1.vin, h2.vy, iL.K, 0.3), 0.3);
  air(V(iL.cx, yi), V(h2.vx, h2.vy), h2.d);
  mark('z');
  const F = { x: row1.x0 + row1.width + L.funnelDx, y: 0.55, r0: 1.72 };
  const land = V(F.x - 0.5, F.y, F.r0);
  const h3 = hopV(zL, yz, land.y, zL.cx, land.x, yz + L.hop * 1.15);
  contact(zL, zL.cx, 0, spring(h2.vin, h3.vy, zL.K, 0.36), 0.36);
  air(V(zL.cx, yz), V(h3.vx, h3.vy, land.z / h3.d), h3.d);
  mark('funnel');

  // ---- funnel swirl: radius shrinks, spin speeds up ----
  const phi0 = Math.atan2(land.x - F.x, land.z),
    rho0 = Math.hypot(land.x - F.x, land.z),
    SW = 1.5,
    turns = 2.25 * Math.PI * 2 - phi0;
  F.depth = 2.0;
  const w0 = Math.max(2.5, h3.vx / rho0),
    acc = (2 * (turns - w0 * SW)) / (SW * SW);
  const vOut = 7;
  const swirl = (t, p) => {
    const s = t / SW,
      rho = rho0 * (1 - Math.pow(s, 2.1)),
      a = phi0 + w0 * t + 0.5 * acc * t * t;
    p.set(F.x + rho * Math.sin(a), F.y - herm(t, SW, 0, 0.4, F.depth, vOut), rho * Math.cos(a));
  };
  push(SW, swirl, { swirl: true });
  const out = V(F.x, F.y - F.depth, 0);
  const Ry = row2.baseline - 0.02 - 0.125 + SEAT; // ball centre while it runs under "Ali"
  const bendR = 1.7,
    fall1 = out.y - (Ry + bendR),
    t1 = (-vOut + Math.sqrt(vOut * vOut + 2 * G * fall1)) / G;
  air(out, V(0, -vOut), t1);
  mark('bend');
  const xl = row2.x0 - L.lead;
  const tk1 = turtle(F.x, Ry + bendR, -90).arc(bendR, -90);
  tk1.line(tk1.pos.x - xl);
  roll('intake', new Track(tk1.pts, -1), vOut + G * t1, 8.5);
  mark('drop');

  // ---- 2. platform ----
  const v2 = 6.5,
    hf = L.drop,
    tf = Math.sqrt((2 * hf) / G),
    a2 = V(xl, Ry),
    c0 = V(xl - v2 * tf, Ry - hf);
  air(a2, V(-v2, 0), tf);
  mark('catch');
  const vy2 = G * tf,
    spd = Math.hypot(v2, vy2),
    hd = Math.atan2(-vy2, -v2) / RAD + 360;
  const tk2 = turtle(c0.x, c0.y, hd)
    .arc(2.7, 354 - hd)
    .line(L.entry);
  const e2 = tk2.pos;
  roll('entry', new Track(tk2.pts, 1), spd, 7.2);
  const W = { R: 2.9, a0: 122 * RAD, a1: -12 * RAD, w: 2.05 };
  const tj = 0.2,
    vE = V(Math.cos(-6 * RAD) * 7.2, Math.sin(-6 * RAD) * 7.2);
  air(e2, vE, tj);
  mark('wheel');
  const w1 = V(e2.x + vE.x * tj, e2.y + vE.y * tj - 0.5 * G * tj * tj);
  W.x = w1.x - W.R * Math.cos(W.a0);
  W.y = w1.y - W.R * Math.sin(W.a0);
  W.t0 = T;
  const wd = (W.a0 - W.a1) / W.w;
  push(
    wd,
    (t, p, u) => {
      const a = W.a0 - W.w * t;
      p.set(W.x + W.R * Math.cos(a), W.y + W.R * Math.sin(a), 0);
      u.set(Math.cos(a), Math.sin(a), 0);
    },
    { wheel: true },
  );
  mark('exit');
  const w2 = V(W.x + W.R * Math.cos(W.a1), W.y + W.R * Math.sin(W.a1)),
    vw = V(Math.sin(W.a1) * W.w * W.R, -Math.cos(W.a1) * W.w * W.R),
    t3 = 0.27;
  air(w2, vw, t3);
  const c3 = V(w2.x + vw.x * t3, w2.y + vw.y * t3 - 0.5 * G * t3 * t3),
    v3 = V(vw.x, vw.y - G * t3),
    h3a = Math.atan2(v3.y, v3.x) / RAD;
  const tk3 = turtle(c3.x, c3.y, h3a)
    .arc(2.0, -5 - h3a)
    .line(3.2);
  const fork = tk3.pos;
  ev.fork = T + (2 * new Track(tk3.pts, 1).length) / (v3.length() + 8);
  const up3 = turtle(fork.x, fork.y, -5).line(1.2).arc(9, 10, -1.5).line(16);
  tk3.line(0.8).arc(4, -34).line(1.4).arc(4, 34).line(0.6);
  tracks.upper = new Track(up3.pts, 1);
  roll('lower', new Track(tk3.pts, 1), v3.length(), 8.5);
  mark('drop2');

  // ---- 3. databank ----
  const e3 = tk3.pos,
    vl = V(Math.cos(-5 * RAD) * 8.5, Math.sin(-5 * RAD) * 8.5),
    t4 = L.drop2T;
  air(e3, vl, t4);
  mark('catch2');
  const c4 = V(e3.x + vl.x * t4, e3.y + vl.y * t4 - 0.5 * G * t4 * t4),
    v4 = V(vl.x, vl.y - G * t4),
    h4 = Math.atan2(v4.y, v4.x) / RAD;
  const vs = 7,
    RZ = -1.35;
  const tk4 = turtle(c4.x, c4.y, h4).arc(2.6, -(180 + h4), RZ);
  roll('catch2', new Track(tk4.pts, -1), v4.length(), vs);
  mark('sort');
  const S = tk4.pos,
    bins = [0, 1, 2, 3].map((i) => S.x - 3.0 - BIN.w * i),
    HOME = 2;
  const D = { S, bins, HOME, vs, z: RZ, top: S.y - 1.75, floor: S.y - 1.75 - BIN.h, t0: T };
  D.track = new Track(
    [
      [S.x + 26, S.y, RZ],
      [S.x + 13, S.y, RZ],
      [S.x, S.y, RZ],
      [S.x - 8, S.y, RZ],
      [S.x - 21, S.y, RZ],
    ],
    -1,
  );
  const kickX = bins[HOME] + 1.15,
    dist = S.x - kickX;
  push(dist / vs, (t, p) => p.set(S.x - vs * t, S.y, RZ), { sorter: true });
  mark('kick');
  D.redRow = 3;
  const yl = D.floor + 0.15 + 0.43 + (D.redRow - 1) * 0.75 + 0.98; // sits in the pocket between four balls
  const kv = 5,
    td = (kv + Math.sqrt(kv * kv + 2 * G * (S.y - yl))) / G;
  air(V(kickX, S.y, RZ), V(-1.15 / td, kv, (BIN.z - RZ) / td), td);
  mark('home');
  const by = 4.2,
    bt = (2 * by) / G;
  air(V(bins[HOME], yl, BIN.z), V(0, by), bt);
  air(V(bins[HOME], yl, BIN.z), V(0, 1.6), 3.2 / G);
  push(1.1, (t, p) => p.set(bins[HOME], yl, BIN.z), { contact: true });
  mark('end');

  const find = (tau) => {
    let a = 0,
      b = segs.length - 1;
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (segs[m].t0 <= tau) a = m;
      else b = m - 1;
    }
    return segs[a];
  };
  const evalAt = (tau, p, u) => {
    const s = find(tau);
    if (u) u.copy(UP);
    s.fn(clamp(tau - s.t0, 0, s.dur), p, u || tmpU);
    return s;
  };
  const tmpU = V(0, 0);

  // ---- rolling: orientation integrated from the distance travelled ----
  const N = Math.ceil(T / 0.004),
    q = new Float32Array((N + 1) * 4),
    cur = new THREE.Quaternion(),
    dq = new THREE.Quaternion(),
    a = V(0, 0),
    b = V(0, 0),
    up = V(0, 1),
    d = V(0, 0),
    ax = V(0, 0, 1);
  const rEff = Math.sqrt(R * R - (((GAUGE / 2) * R) / (R + 0.125)) ** 2);
  let spin = 0;
  cur.setFromEuler(new THREE.Euler(0.1, -0.12, 0.14));
  evalAt(0, a, up);
  cur.toArray(q, 0);
  for (let k = 1; k <= N; k++) {
    const s = evalAt((k / N) * T, b, up);
    d.subVectors(b, a);
    if (s.air) {
      dq.setFromAxisAngle(ax, spin);
      cur.premultiply(dq);
    } // keeps its spin in the air
    else if (s.contact) {
      spin *= 0.985;
      if (s.t0 < 1) spin = -0.022 * clamp(((k / N) * T - 0.65) * 5);
      dq.setFromAxisAngle(ax, spin);
      cur.premultiply(dq);
      if (s.t0 > ev.home) spin = 0;
    } else if (d.lengthSq() > 1e-10) {
      const target = d.length() / (s.swirl ? R : rEff);
      spin += (target - spin) * 0.12;
      ax.crossVectors(up, d).normalize();
      dq.setFromAxisAngle(ax, spin);
      cur.premultiply(dq);
    }
    cur.normalize();
    cur.toArray(q, k * 4);
    a.copy(b);
  }
  const quatAt = (tau, out2) => {
    const f = clamp(tau / T) * N,
      i = Math.min(N - 1, Math.floor(f));
    return out2.fromArray(q, i * 4).slerp(dq.fromArray(q, i * 4 + 4), f - i);
  };

  // letter compression: contact curve while touched, then a ring-down that starts at the release speed
  const squash = (it, tau) => {
    let c = 0;
    for (const h of it.hits) {
      const t = tau - h.t0;
      if (t < 0) continue;
      if (t <= h.dur) c = h.c(t);
      else {
        const e = 1e-3,
          sl = (h.c(h.dur) - h.c(h.dur - e)) / e;
        if (Math.abs(sl) > 0.1) {
          const x = t - h.dur;
          c = (sl / 15) * Math.exp(-5 * x) * Math.sin(15 * x);
        }
      }
    }
    return c;
  };
  return { segs, ev, tracks, T, evalAt, quatAt, squash, F, W, D, fork, Ry, xl, o, ox };
}

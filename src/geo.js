// Geometry helpers: a soft extruder with real bevels and smooth normals, and the two-tube rail.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GAUGE, TUBE, SEAT, WALL_Z } from './config.js';

const area = (c) => {
  let a = 0;
  for (let i = 0; i < c.length; i++) {
    const p = c[i],
      q = c[(i + 1) % c.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
};

function contourNormals(c) {
  // inward (right hand side of travel), mitred
  const n = c.length,
    out = [];
  for (let i = 0; i < n; i++) {
    const a = c[(i + n - 1) % n],
      b = c[i],
      d = c[(i + 1) % n];
    let x1 = b[1] - a[1],
      y1 = a[0] - b[0],
      x2 = d[1] - b[1],
      y2 = b[0] - d[0];
    const l1 = Math.hypot(x1, y1) || 1,
      l2 = Math.hypot(x2, y2) || 1;
    x1 /= l1;
    y1 /= l1;
    x2 /= l2;
    y2 /= l2;
    const k = Math.max(0.35, 1 + x1 * x2 + y1 * y2);
    const mx = (x1 + x2) / k,
      my = (y1 + y2) / k,
      l = Math.hypot(mx, my) || 1;
    out.push([mx, my, mx / l, my / l]);
  }
  return out;
}

// contours: [{pts, holes:[pts]}], outers are turned clockwise and holes counter-clockwise.
// Returns {position, normal, index}; same input topology gives the same index order.
function extrudeArrays(shapes, depth, bevel, steps, refIndex, triFrom) {
  let shapeNo = -1;
  const pos = [],
    nor = [],
    idx = [];
  for (const sh of shapes) {
    shapeNo++;
    const orient = (q) =>
      [q.pts, ...(q.holes || [])].map((c, i) => (area(c) < 0 === (i === 0) ? c : c.slice().reverse()));
    const cs = [sh.pts, ...(sh.holes || [])].map((c, i) => (area(c) < 0 === (i === 0) ? c : c.slice().reverse()));
    const ns = cs.map(contourNormals);
    const rings = [];
    for (let s = 0; s <= steps; s++) {
      const a = ((s / steps) * Math.PI) / 2;
      rings.push([bevel * (1 - Math.sin(a)), depth / 2 - bevel + bevel * Math.cos(a), Math.cos(a), Math.sin(a)]);
    }
    for (let s = steps; s >= 0; s--) {
      const r = rings[s];
      rings.push([r[0], -r[1], -r[2], r[3]]);
    }
    cs.forEach((c, ci) => {
      const base = pos.length / 3,
        n = c.length;
      for (const [ins, z, nz, nr] of rings)
        c.forEach((p, i) => {
          const m = ns[ci][i];
          pos.push(p[0] + m[0] * ins, p[1] + m[1] * ins, z);
          nor.push(-m[2] * nr, -m[3] * nr, nz);
        });
      if (!refIndex)
        for (let r = 0; r < rings.length - 1; r++)
          for (let i = 0; i < n; i++) {
            const j = (i + 1) % n,
              a = base + r * n + i,
              b = base + r * n + j,
              cc = a + n,
              d = b + n;
            idx.push(a, b, cc, b, d, cc);
          }
    });
    const capStart = pos.length / 3;
    let tot = 0;
    const inset = cs.map((c, ci) => c.map((p, i) => [p[0] + ns[ci][i][0] * bevel, p[1] + ns[ci][i][1] * bevel]));
    for (const side of [1, -1])
      for (const c of inset)
        for (const p of c) {
          pos.push(p[0], p[1], (side * depth) / 2);
          nor.push(0, 0, side);
          if (side > 0) tot++;
        }
    if (!refIndex) {
      const v = (c) => c.map((p) => new THREE.Vector2(p[0], p[1]));
      const tri = triFrom ? orient(triFrom[shapeNo]) : inset,
        flat = tri.flat(); // triangulate on the roomier master
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v(tri[0]), tri.slice(1).map(v))) {
        const A = flat[a],
          B = flat[b],
          C = flat[c];
        const ccw = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]) > 0;
        const t = ccw ? [a, b, c] : [a, c, b];
        idx.push(...t.map((k) => k + capStart), capStart + tot + t[0], capStart + tot + t[2], capStart + tot + t[1]);
      }
    }
  }
  return { pos, nor, idx: refIndex || idx };
}
export function softExtrude(shapes, { depth = 1, bevel = 0.12, steps = 4, target } = {}) {
  const a = extrudeArrays(shapes, depth, bevel, steps, null, target);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(a.nor, 3));
  g.setIndex(a.idx);
  if (target) {
    const b = extrudeArrays(target, depth, bevel, steps, a.idx);
    g.morphAttributes.position = [
      new THREE.Float32BufferAttribute(
        b.pos.map((v, i) => v - a.pos[i]),
        3,
      ),
    ];
    g.morphAttributes.normal = [
      new THREE.Float32BufferAttribute(
        b.nor.map((v, i) => v - a.nor[i]),
        3,
      ),
    ];
    g.morphTargetsRelative = true;
  } else {
    // planar uv, for the maple grain
    const uv = [];
    for (let i = 0; i < a.pos.length; i += 3) uv.push(a.pos[i] * 0.16, (a.pos[i + 1] + a.pos[i + 2]) * 0.16);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  }
  g.computeBoundingSphere();
  return g;
}

export const circle = (x, y, r, n = 48) =>
  Array.from({ length: n }, (_, i) => [x + r * Math.cos((i / n) * 6.28318), y + r * Math.sin((i / n) * 6.28318)]);

export function gearShape(teeth, r, h = 0.62) {
  const per = 16,
    pts = [];
  for (let i = 0; i < teeth * per; i++) {
    const f = Math.cos((i / per) * Math.PI * 2),
      s = Math.tanh(f * 2.1) / Math.tanh(2.1),
      a = (i / (teeth * per)) * Math.PI * 2;
    pts.push([(r + (s * h) / 2) * Math.cos(a), (r + (s * h) / 2) * Math.sin(a)]);
  }
  const holes = [circle(0, 0, 0.42, 32)];
  const n = r > 2.4 ? 5 : 0;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    holes.push(circle(Math.cos(a) * r * 0.54, Math.sin(a) * r * 0.54, r * 0.2, 36));
  }
  return [{ pts, holes }];
}

// Wheel with half-round cups cut in its rim: a ball at radius `rc` sits in each cup.
export function cupWheelShape(cups, ro, rc, rn) {
  const d = Math.acos((ro * ro + rc * rc - rn * rn) / (2 * ro * rc)),
    pts = [];
  const lx = ro * Math.cos(d) - rc,
    ly = ro * Math.sin(d),
    a0 = Math.atan2(ly, lx);
  const step = (Math.PI * 2) / cups;
  for (let k = 0; k < cups; k++) {
    const c = k * step;
    for (let i = 0; i <= 22; i++) {
      // round the bottom of the cup, from the clockwise lip to the other one
      const a = -a0 - (i / 22) * (Math.PI * 2 - 2 * a0),
        x = rc + rn * Math.cos(a),
        y = rn * Math.sin(a);
      pts.push([x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)]);
    }
    for (let i = 1; i < 14; i++) {
      const a = c + d + (i / 14) * (step - 2 * d);
      pts.push([ro * Math.cos(a), ro * Math.sin(a)]);
    }
  }
  // soften the lips
  let p = pts;
  for (let k = 0; k < 2; k++)
    p = p.map((q, i) => {
      const a = p[(i + p.length - 1) % p.length],
        b = p[(i + 1) % p.length];
      return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4];
    });
  const holes = [circle(0, 0, 0.4, 32)];
  for (let k = 0; k < cups; k++) {
    const a = (k + 0.5) * step;
    holes.push(circle(Math.cos(a) * rc * 0.62, Math.sin(a) * rc * 0.62, rc * 0.155, 32));
  }
  return [{ pts: p, holes }];
}

// A track holds a dense look-up of positions and frames along a Catmull-Rom curve.
export class Track {
  constructor(points, side = 1) {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
      false,
      'centripetal',
    );
    this.curve = curve;
    curve.arcLengthDivisions = points.length * 24;
    this.length = curve.getLength();
    const n = (this.n = Math.max(8, Math.ceil(this.length / 0.1)));
    this.p = curve.getSpacedPoints(n);
    this.t = this.p.map((_, i) =>
      this.p[Math.min(n, i + 1)]
        .clone()
        .sub(this.p[Math.max(0, i - 1)])
        .normalize(),
    );
    this.s = this.t.map((t) => new THREE.Vector3(0, 0, side).addScaledVector(t, -t.z * side).normalize());
    this.u = this.t.map((t, i) => this.s[i].clone().cross(t).normalize());
  }
  at(s, pos, up) {
    const f = (s / this.length) * this.n,
      i = Math.max(0, Math.min(this.n - 1, Math.floor(f))),
      k = f - i; // extrapolates past the ends
    pos.lerpVectors(this.p[i], this.p[i + 1], k);
    if (up) up.lerpVectors(this.u[i], this.u[i + 1], Math.max(0, Math.min(1, k))).normalize();
    return pos;
  }
}

export function railGeometry(track, from = 0, to = track.length) {
  const parts = [],
    seg = 12,
    i0 = Math.round((from / track.length) * track.n),
    i1 = Math.round((to / track.length) * track.n);
  const c = new THREE.Vector3(),
    v = new THREE.Vector3(),
    nrm = new THREE.Vector3();
  for (const sd of [-1, 1]) {
    const pos = [],
      nor = [],
      uv = [],
      idx = [];
    const n = i1 - i0;
    for (let i = i0; i <= i1; i++) {
      c.copy(track.p[i])
        .addScaledVector(track.u[i], -SEAT)
        .addScaledVector(track.s[i], (sd * GAUGE) / 2);
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        nrm.copy(track.u[i]).multiplyScalar(Math.cos(a)).addScaledVector(track.s[i], Math.sin(a));
        v.copy(c).addScaledVector(nrm, TUBE);
        pos.push(v.x, v.y, v.z);
        nor.push(nrm.x, nrm.y, nrm.z);
        uv.push(i * 0.05, j / seg);
      }
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < seg; j++) {
        const a = i * (seg + 1) + j,
          b = a + seg + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    parts.push(g);
    for (const i of [i0, i1]) {
      // round knobs on the ends
      const e = new THREE.SphereGeometry(TUBE * 1.55, 16, 12);
      c.copy(track.p[i])
        .addScaledVector(track.u[i], -SEAT)
        .addScaledVector(track.s[i], (sd * GAUGE) / 2);
      e.translate(c.x, c.y, c.z);
      parts.push(e);
    }
  }
  return mergeGeometries(parts);
}

// Ties under the rail and pegs back to the wall. Returns {ties, pegs, flanges} matrices.
export function railSupports(
  track,
  { from = 0.5, to = track.length - 0.5, tie = 1.5, peg = 2, skip = () => false } = {},
  out,
) {
  const m = new THREE.Matrix4(),
    p = new THREE.Vector3(),
    u = new THREE.Vector3(),
    t = new THREE.Vector3(),
    s = new THREE.Vector3();
  const count = Math.max(1, Math.round((to - from) / tie));
  for (let k = 0; k <= count; k++) {
    const d = from + (k / count) * (to - from),
      i = Math.min(track.n, Math.round((d / track.length) * track.n));
    t.copy(track.t[i]);
    u.copy(track.u[i]);
    s.copy(track.s[i]);
    p.copy(track.p[i]).addScaledVector(u, -SEAT);
    out.ties.push(new THREE.Matrix4().makeBasis(s, u, t).setPosition(p));
    p.addScaledVector(u, -GAUGE / 2 - 0.02);
    if (k % peg === (peg > 1 ? 1 : 0) && !skip(p)) {
      const len = p.z - WALL_Z;
      out.pegs.push(
        m
          .clone()
          .makeScale(1, 1, len)
          .setPosition(p.x, p.y, WALL_Z + len / 2),
      );
      out.flanges.push(m.clone().makeTranslation(p.x, p.y, WALL_Z + 0.1));
    }
  }
}
export { mergeGeometries };

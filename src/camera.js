// Camera and scroll timing, baked once per layout. Everything is a table over scroll progress and is
// blurred with a Gaussian, so the camera has no corners even though the ball bounces.
import * as THREE from 'three';
import { lerp, clamp } from './config.js';

const N = 2400;
const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);
function gauss(a, sigma) {
  const r = Math.ceil(sigma * 3),
    k = [];
  let sum = 0;
  for (let i = -r; i <= r; i++) {
    const v = Math.exp((-i * i) / (2 * sigma * sigma));
    k.push(v);
    sum += v;
  }
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) {
    let v = 0;
    for (let j = -r; j <= r; j++) v += a[clamp(i + j, 0, a.length - 1)] * k[j + r];
    out[i] = v / sum;
  }
  return out;
}
const sample = (a, p) => {
  const f = clamp(p) * (a.length - 1),
    i = Math.min(a.length - 2, Math.floor(f));
  return a[i] + (a[i + 1] - a[i]) * (f - i);
};
const at = (keys, x, prop) => {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].t <= x) i++;
  const a = keys[i],
    b = keys[i + 1];
  return lerp(a[prop], b[prop], ease(clamp((x - a.t) / (b.t - a.t || 1))));
};

export class Director {
  constructor(path, keys, pace, sigma = 0.019) {
    // pace: how much scroll each machine second gets -> monotone map progress -> tau
    const M = 4000,
      cum = new Float32Array(M + 1);
    const w = gauss(
      Float32Array.from({ length: M + 1 }, (_, i) => at(pace, (i / M) * path.T, 'w')),
      60,
    );
    for (let i = 1; i <= M; i++) cum[i] = cum[i - 1] + (w[i] + w[i - 1]) / 2;
    this.tau = new Float32Array(N + 1);
    let j = 0;
    for (let i = 0; i <= N; i++) {
      const g = (i / N) * cum[M];
      while (j < M - 1 && cum[j + 1] < g) j++;
      this.tau[i] = (path.T * (j + clamp((g - cum[j]) / (cum[j + 1] - cum[j])))) / M;
    }
    const p = new THREE.Vector3(),
      s = sigma * N;
    const bx = new Float32Array(N + 1),
      by = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) {
      path.evalAt(this.tau[i], p);
      bx[i] = p.x;
      by[i] = p.y;
    }
    const sx = gauss(bx, s),
      sy = gauss(by, s),
      raw = { x: [], y: [], H: [], yaw: [], pitch: [] };
    for (let i = 0; i <= N; i++) {
      const t = this.tau[i],
        k = at(keys, t, 'k');
      raw.x.push(lerp(at(keys, t, 'ax'), sx[i] + at(keys, t, 'ox'), k));
      raw.y.push(lerp(at(keys, t, 'ay'), sy[i] + at(keys, t, 'oy'), k));
      for (const q of ['H', 'yaw', 'pitch']) raw[q].push(at(keys, t, q));
    }
    this.t = {};
    for (const q in raw) this.t[q] = gauss(raw[q], s);
  }
  tauAt(p) {
    return sample(this.tau, p);
  }
  pAt(tau) {
    let a = 0,
      b = N;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (this.tau[m] <= tau) a = m;
      else b = m;
    }
    return (a + (tau - this.tau[a]) / (this.tau[b] - this.tau[a] || 1)) / N;
  }
  apply(cam, p, scaleH, px = 0, py = 0) {
    const g = (q) => sample(this.t[q], p),
      H = g('H') * scaleH,
      d = H / (2 * Math.tan((cam.fov * Math.PI) / 360));
    const yaw = ((g('yaw') + px * 3.2) * Math.PI) / 180,
      pit = ((g('pitch') + py * 2.2) * Math.PI) / 180,
      x = g('x'),
      y = g('y');
    cam.position.set(x + Math.sin(yaw) * Math.cos(pit) * d, y + Math.sin(pit) * d, Math.cos(yaw) * Math.cos(pit) * d);
    cam.lookAt(x, y, 0);
    this.x = x;
    this.y = y;
    this.H = H;
    return this;
  }
}

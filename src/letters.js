// "Moiz Ali" as soft rubber letters. Width is Anybody's own wdth axis (narrow and wide masters are
// morph targets); a vertex-shader dent follows the ball.
import * as THREE from 'three';
import glyphs from './glyphs.json';
import { softExtrude } from './geo.js';

const HOLED = { o: true, A: true };

// TrueType contour -> dense points, with filleted corners. Same counts for both masters.
function densify(cn0, cw0, E) {
  // drop doubled points (they break the mitres), judged on both masters
  const near = (c, i) => {
    const q = c[(i + 1) % c.length];
    return Math.hypot(c[i][0] - q[0], c[i][1] - q[1]) < 0.012;
  };
  const keep = cn0.map((_, i) => !(near(cn0, i) && near(cw0, i))),
    cn = cn0.filter((_, i) => keep[i]),
    cw = cw0.filter((_, i) => keep[i]);
  const expand = (c) => {
    const o = [];
    c.forEach((p, i) => {
      const q = c[(i + 1) % c.length];
      o.push(p);
      if (!p[2] && !q[2]) o.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 1]);
    });
    return o;
  };
  const A = expand(cn).map((p) => [p[0] * E, p[1] * E, p[2]]),
    B = expand(cw).map((p) => [p[0] * E, p[1] * E, p[2]]);
  const n = B.length,
    ra = [],
    rb = [];
  const dir = (a, b) => {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      l = Math.hypot(x, y) || 1;
    return [x / l, y / l, l];
  };
  const corner = B.map((p, i) => {
    if (!p[2]) return false;
    const a = dir(B[(i + n - 1) % n], p),
      b = dir(p, B[(i + 1) % n]);
    return a[0] * b[0] + a[1] * b[1] < 0.85;
  });
  const fil = (P, i, out) => {
    // quadratic fillet
    const a = P[(i + n - 1) % n],
      p = P[i],
      b = P[(i + 1) % n],
      da = dir(p, a),
      db = dir(p, b);
    const ka = Math.min(0.045 * E, da[2] * 0.42),
      kb = Math.min(0.045 * E, db[2] * 0.42);
    const s = [p[0] + da[0] * ka, p[1] + da[1] * ka],
      e = [p[0] + db[0] * kb, p[1] + db[1] * kb];
    if (out)
      for (let k = 0; k <= 5; k++) {
        const t = k / 5,
          u = 1 - t;
        out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]);
      }
    return [s, e];
  };
  const run = (P, out) => {
    for (let i = 0; i < n; i++) {
      const p = P[i],
        j = (i + 1) % n,
        q = P[j];
      if (!p[2]) continue;
      let start = p;
      if (corner[i]) start = fil(P, i, out)[1];
      else out.push([p[0], p[1]]);
      if (q[2]) {
        // straight edge, subdivided so the dent has something to bend
        const end = corner[j] ? fil(P, j)[0] : q;
        const m = Math.max(1, Math.round(dir(B[i], B[j])[2] / (0.05 * E)));
        for (let k = 1; k < m; k++)
          out.push([start[0] + ((end[0] - start[0]) * k) / m, start[1] + ((end[1] - start[1]) * k) / m]);
      } else {
        const r = P[(i + 2) % n];
        for (let k = 1; k < 9; k++) {
          const t = k / 9,
            u = 1 - t;
          out.push([u * u * p[0] + 2 * u * t * q[0] + t * t * r[0], u * u * p[1] + 2 * u * t * q[1] + t * t * r[1]]);
        }
      }
    }
  };
  run(A, ra);
  run(B, rb);
  return [ra, rb];
}

const DENT = /* glsl */ `
  { float dx = transformed.x * uSx + uX - uBall.x;
    float hN = clamp(transformed.y / uH, 0.0, 1.0);
    float a = exp(-dx*dx/1.25) * uDentTop * smoothstep(0.35, 1.0, hN);
    float bb = exp(-dx*dx/1.05) * uDentBot * pow(1.0 - hN, 1.6);
    vLift = hN;
    transformed.y += (bb - a) / uSy; }`;
function dentable(mat, u) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLift;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.72, 1.16, vLift);');
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
      varying float vLift; uniform vec2 uBall; uniform float uDentTop, uDentBot, uH, uX, uSx, uSy;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        { float dx = position.x + uX - uBall.x; float hN = clamp(position.y / uH, 0.0, 1.0);
          float k = exp(-dx*dx/1.25) * 2.0*dx/1.25 * uDentTop * smoothstep(0.35,1.0,hN) - exp(-dx*dx/1.05) * 2.0*dx/1.05 * uDentBot * pow(1.0-hN,1.6);
          objectNormal.x -= k * objectNormal.y; objectNormal = normalize(objectNormal); }`,
      )
      .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\n' + DENT);
  };
  mat.customProgramCacheKey = () => 'dent';
  return mat;
}

export class Letters {
  constructor(text, { E, mix, baseline, x0, depth, material, track = 0 }) {
    Object.assign(this, { E, mix, baseline, x0, track });
    this.group = new THREE.Group();
    this.items = [...text].map((ch) => {
      const g = glyphs[ch];
      const cs = g.n.c.map((c, i) => densify(c, g.w.c[i], E));
      const shapes = (k) => (HOLED[ch] ? [{ pts: cs[0][k], holes: [cs[1][k]] }] : cs.map((c) => ({ pts: c[k] })));
      const geo = softExtrude(shapes(0), { depth, bevel: 0.05 * E, steps: 5, target: shapes(1) });
      const H = Math.max(...cs.flat(2).map((p) => p[1]));
      const u = {
        uBall: { value: new THREE.Vector2(99, 99) },
        uDentTop: { value: 0 },
        uDentBot: { value: 0 },
        uH: { value: H },
        uX: { value: 0 },
        uSx: { value: 1 },
        uSy: { value: 1 },
      };
      const mesh = new THREE.Mesh(geo, dentable(material.clone(), u));
      mesh.customDepthMaterial = dentable(new THREE.MeshDepthMaterial(), u);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return { ch, mesh, u, H, n: g.n.adv * E, w: g.w.adv * E, c: 0 };
    });
    this.width = this.items.reduce((s, i) => s + i.n + (i.w - i.n) * mix, 0) + track * (text.length - 1);
    this.layout();
  }
  // Every letter keeps the row width: when one spreads, the others give way.
  layout() {
    let want = 0,
      flex = 0;
    for (const i of this.items) {
      i.m = this.mix + 0.45 * i.c;
      want += (i.m - this.mix) * (i.w - i.n);
      flex += i.w - i.n;
    }
    const back = want / flex;
    let x = this.x0;
    for (const i of this.items) {
      i.m = Math.max(-0.05, i.m - back);
      const a = i.n + (i.w - i.n) * i.m;
      i.x = x;
      i.cx = x + a / 2;
      i.adv = a;
      x += a + this.track;
    }
  }
  top(i) {
    return this.baseline + i.H;
  }
  apply(ball, bottomPush) {
    this.layout();
    for (const i of this.items) {
      const sy = 1 - 0.32 * i.c;
      i.mesh.position.set(i.x, this.baseline, 0);
      i.mesh.scale.set(1, sy, 1);
      i.mesh.morphTargetInfluences[0] = i.m;
      i.u.uBall.value.set(ball.x, ball.y);
      i.u.uX.value = i.x;
      i.u.uSy.value = sy;
      i.u.uDentTop.value = Math.max(0, i.c) * i.dent;
      i.u.uDentBot.value = bottomPush;
    }
  }
}

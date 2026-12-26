// Assembles one machine for one layout: letters, path, stations, ball, camera tables.
import * as THREE from 'three';
import { R } from './config.js';
import { Letters } from './letters.js';
import { buildPath } from './path.js';
import { Fixtures, buildIntake, buildPlatform, buildDatabank, buildCrowd } from './stations.js';
import { Director } from './camera.js';
import { pace } from './layouts.js';

const total = (glyphW, E, mix) => glyphW.reduce((s, [n, w]) => s + (n + (w - n) * mix) * E, 0);
export class Machine {
  constructor(L, mats) {
    this.L = L;
    const root = (this.root = new THREE.Group());
    const w1 =
      total(
        [
          [0.6045, 1.408],
          [0.37, 1.082],
          [0.1895, 0.474],
          [0.252, 0.94],
        ],
        L.E,
        L.mix,
      ) +
      3 * L.track;
    const row1 = (this.row1 = new Letters('Moiz', {
      E: L.E,
      mix: L.mix,
      baseline: 0,
      x0: -w1 / 2,
      depth: L.depth,
      track: L.track,
      material: mats.letter,
    }));
    const row2 = (this.row2 = new Letters('Ali', {
      E: L.E,
      mix: L.ali,
      baseline: L.row2,
      x0: -w1 / 2 + L.aliX,
      depth: L.depth,
      track: L.track,
      material: mats.letter,
    }));
    root.add(row1.group, row2.group);
    const P = (this.path = buildPath(L, row1, row2)),
      fx = new Fixtures();
    this.parts = [buildIntake(root, P, mats, fx, L), buildPlatform(root, P, mats, fx)];
    this.crowd = buildCrowd(root, P, mats, fx);
    this.parts.push(buildDatabank(root, P, mats, fx));
    fx.build(root, mats);
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 48), mats.ball);
    this.ball.castShadow = this.ball.receiveShadow = true;
    this.ball.frustumCulled = false;
    root.add(this.ball);
    this.director = new Director(P, L.keys(P), pace(P));
  }
  update(p, time, intro = null) {
    const P = this.path,
      tau = (this.tau = this.director.tauAt(p)),
      b = this.ball.position;
    P.evalAt(tau, b);
    P.quatAt(tau, this.ball.quaternion);
    for (const row of [this.row1, this.row2]) for (const it of row.items) it.c = P.squash(it, tau);
    if (intro) {
      const k = Math.max(0, 1 - tau / 0.6);
      this.row1.items[1].c += intro.c * k;
      b.y += intro.y - intro.c * k * P.o.K;
    }
    this.row1.apply(b, 0);
    const near = Math.max(0, 1 - Math.abs(b.y - P.Ry) / 0.9);
    this.row2.apply(b, 1.46 * near);
    for (const f of this.parts) f(tau, time);
    this.crowd.update(tau, time);
  }
}

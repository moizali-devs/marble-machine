import * as THREE from 'three';
import { COLORS } from './config.js';

// A photographer's cyclorama: neutral room, one big overhead softbox, two strips and a floor bounce.
export function studioEnvironment(renderer) {
  const s = new THREE.Scene();
  const box = new THREE.BoxGeometry();
  const add = (c, i, p, sc) => {
    const m = new THREE.Mesh(
      box,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }),
    );
    m.position.set(...p);
    m.scale.set(...sc);
    s.add(m);
  };
  add('#8d8a90', 0.62, [0, 0, 0], [40, 30, 40]);
  add('#ffffff', 9, [-4, 13, 5], [14, 0.4, 9]);
  add('#fff4e6', 7, [-17, 3, 8], [0.4, 13, 5]);
  add('#eaf0ff', 5, [17, 1, 4], [0.4, 16, 3]);
  add('#ffffff', 1.5, [0, -13, 6], [30, 0.4, 20]);
  add('#ffffff', 1.0, [3, 5, 19], [14, 8, 0.4]);
  add('#ffffff', 0.72, [0, 0, -18], [40, 30, 0.4]); // bright backdrop, so edges do not reflect a dark room
  add('#2a2a33', 1, [0, -7, 18], [30, 3, 0.4]);
  const pm = new THREE.PMREMGenerator(renderer),
    rt = pm.fromScene(s, 0.02);
  pm.dispose();
  box.dispose();
  s.traverse((o) => o.material && o.material.dispose());
  return rt.texture;
}

function mapleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#e9bd85';
  x.fillRect(0, 0, 512, 512);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) {
    const y = rnd() * 512,
      a = 4 + rnd() * 9,
      w = 0.6 + rnd() * 2.6;
    x.strokeStyle = `rgba(${(150 + rnd() * 40) | 0},${(88 + rnd() * 30) | 0},40,${0.08 + rnd() * 0.2})`;
    x.lineWidth = w;
    for (const o of [-512, 0, 512]) {
      x.beginPath();
      for (let k = 0; k <= 32; k++) {
        const px = k * 16;
        x.lineTo(px, y + o + Math.sin((k / 32) * Math.PI * 2 + i * 0.13) * a);
      }
      x.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// The red ball: one lacquer red with a cream speech bubble inlaid on all six sides, so from any angle it
// reads as a message, and as rolling. Drawn per direction, so there is no stretching at the poles.
function ballTexture() {
  const W = 1152,
    H = 576,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d'),
    im = x.createImageData(W, H),
    d = im.data;
  const red = [224, 18, 36],
    cream = [255, 241, 220],
    aa = 0.012;
  const cov = (s) => (s < -aa ? 1 : s > aa ? 0 : 0.5 - s / (2 * aa));
  for (let j = 0, k = 0; j < H; j++) {
    const th = ((j + 0.5) / H) * Math.PI,
      y = Math.cos(th),
      st = Math.sin(th);
    for (let i = 0; i < W; i++, k += 4) {
      const ph = ((i + 0.5) / W) * Math.PI * 2,
        X = -Math.cos(ph) * st,
        Z = Math.sin(ph) * st,
        ax = Math.abs(X),
        ay = Math.abs(y),
        az = Math.abs(Z);
      let u, v;
      if (az >= ax && az >= ay) {
        u = X / Z;
        v = y / az;
      } else if (ax >= ay) {
        u = -Z / X;
        v = y / ax;
      } else {
        u = X / ay;
        v = -Z / y;
      }
      let m = 0;
      if (Math.abs(u) < 0.6 && Math.abs(v) < 0.6) {
        const qx = Math.max(Math.abs(u) - 0.2, 0),
          qy = Math.max(Math.abs(v - 0.04) - 0.06, 0);
        let s = Math.hypot(qx, qy) - 0.21; // rounded body
        const t = Math.max(-(u + 0.3), v + 0.0, (u + 0.3) * 0.72 - (v + 0.46) * 0.72);
        s = Math.min(s, t); // tail
        m = cov(s);
        for (const o of [-0.17, 0, 0.17]) m = Math.min(m, 1 - cov(Math.hypot(u - o, v - 0.04) - 0.052));
      }
      for (let n = 0; n < 3; n++) d[k + n] = red[n] + (cream[n] - red[n]) * m;
      d[k + 3] = 255;
    }
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function makeMaterials() {
  const lacquer = (color, o = {}) =>
    new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.16, ...o });
  const chrome = new THREE.MeshStandardMaterial({ color: '#f2f3f7', metalness: 1, roughness: 0.16 });
  const acrylic = (color, opacity) =>
    new THREE.MeshPhysicalMaterial({
      color,
      transparent: true,
      opacity,
      roughness: 0.08,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  return {
    chrome,
    acrylic,
    letter: lacquer('#1238e0', { roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.25 }),
    ball: lacquer('#ffffff', { map: ballTexture(), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 }),
    maple: new THREE.MeshPhysicalMaterial({
      map: mapleTexture(),
      roughness: 0.5,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
    }),
    cream: lacquer(COLORS.cream),
    butter: lacquer(COLORS.butter),
    mint: lacquer(COLORS.mint),
    pink: lacquer(COLORS.pink),
    cobalt: lacquer(COLORS.cobalt),
    orange: lacquer(COLORS.orange),
    small: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }),
  };
}

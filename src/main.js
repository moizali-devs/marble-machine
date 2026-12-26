import * as THREE from 'three';
import './style.css';
import { WORLDS, WALL_Z, clamp, smooth } from './config.js';
import { studioEnvironment, makeMaterials } from './materials.js';
import { Machine } from './machine.js';
import { WIDE, TALL } from './layouts.js';

const $ = (s) => document.querySelector(s),
  html = document.documentElement,
  Q = new URLSearchParams(location.search);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer = null;
if (!reduced && !Q.has('still'))
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('#machine'), antialias: true, powerPreference: 'high-performance' });
  } catch {
    renderer = null;
  }

// The next world's colour is painted across the backdrop along a slanted edge that rises with the fall.
// A straight cross-fade between saturated colours turns to mud half way.
const WIPE = `uniform float edge; uniform vec2 res; float wipe(){ vec2 q = gl_FragCoord.xy / res; float d = edge - q.y - (q.x - .5) * .22; return smoothstep(-.7, .7, d * res.y); }`;
// The wall sits far behind the parts, so its shadow gets a wide penumbra: 18 taps on a big disc.
function softWall(mat, u) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = `uniform vec3 sA, sB; ${WIPE}\n${s.fragmentShader}`.replace(
      'vec4( color,',
      'vec4( mix(sA, sB, wipe()),',
    );
    const c = THREE.ShaderChunk.shadowmap_pars_fragment,
      a = c.indexOf('shadow = ('),
      b = c.indexOf(') * 0.2;', a) + 8;
    s.fragmentShader = s.fragmentShader.replace(
      '#include <shadowmap_pars_fragment>',
      `${c.slice(0, a)} shadow = 0.0; for (int i = 0; i < 18; i++) shadow += texture(shadowMap, vec3(shadowCoord.xy + vogelDiskSample(i, 18, phi) * radius * 3.4, shadowCoord.z)); shadow /= 18.0; ${c.slice(b)}`,
    );
  };
  return mat;
}
async function start() {
  html.classList.add('live');
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  scene.environment = studioEnvironment(renderer);
  scene.environmentIntensity = 0.82;
  const cam = new THREE.PerspectiveCamera(24, 1, 5, 90),
    mats = makeMaterials();
  const key = new THREE.DirectionalLight('#fff6ea', 2.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 5;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 60;
  scene.add(key, key.target);
  const DIR = new THREE.Vector3(-0.42, 0.72, 0.95).normalize();
  const W2 = { edge: { value: -1 }, res: { value: new THREE.Vector2(1, 1) } },
    col = () => ({ value: new THREE.Color() }),
    sh = { sA: col(), sB: col() },
    bgU = { cA: col(), cB: col(), a: { value: 1 } };
  const wallMat = softWall(new THREE.ShadowMaterial({ opacity: 0.4 }), { ...W2, ...sh }),
    wall = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), wallMat);
  wall.receiveShadow = true;
  wall.position.z = WALL_Z;
  scene.add(wall);
  // backdrop: flat world colour with a soft studio falloff and a little dither
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { ...W2, ...bgU },
      vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,1.,1.); }',
      fragmentShader: `varying vec2 v; uniform vec3 cA, cB; uniform float a; ${WIPE}
      void main(){ float d=length((v-vec2(-.35,.45))*vec2(min(a,1.6)*.75,1.)); float l=mix(1.10,.86,smoothstep(.1,1.9,d));
      vec3 k=mix(cA,cB,wipe())*l; gl_FragColor=vec4(k,1.); 
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)/255.; }`,
    }),
  );
  bg.frustumCulled = false;
  const bgScene = new THREE.Scene();
  bgScene.add(bg);

  const machines = {};
  let m = null,
    scaleH = 1;
  const pick = () => (innerWidth / innerHeight < 0.85 ? TALL : WIDE);
  const ensure = (L) => {
    if (!machines[L.key]) {
      machines[L.key] = new Machine(L, mats);
      scene.add(machines[L.key].root);
    }
    return machines[L.key];
  };
  const C = WORLDS.map((w) => ({
    bg: new THREE.Color(w.bg),
    sh: new THREE.Color(w.shadow),
    ink: new THREE.Color(w.ink),
  }));
  const track = $('#scroll'),
    beats = [...document.querySelectorAll('.beat')],
    num = $('#count'),
    fmt = new Intl.NumberFormat('en-US');
  let W = 0,
    H = 0,
    span = 1,
    windows = [],
    half = 14,
    maxDpr = 1.75;
  const setDpr = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, maxDpr));
    renderer.setSize(W, H, false);
    renderer.getDrawingBufferSize(W2.res.value);
  };
  function resize(force) {
    const w = innerWidth,
      h = innerHeight;
    if (!force && w === W && Math.abs(h - H) < 120 && w < 700) return; // ignore the phone address bar
    W = w;
    H = h;
    const L = pick(),
      a = w / h;
    const n = ensure(L);
    if (m !== n) {
      if (m) m.root.visible = false;
      m = n;
      m.root.visible = true;
    }
    setDpr();
    cam.aspect = a;
    cam.updateProjectionMatrix();
    scaleH = Math.max(1, L.baseAspect / a);
    bgU.a.value = a;
    html.dataset.layout = L.key;
    // one shadow frustum per layout, so no scroll position can change its scale
    half = Math.max(...m.director.t.H) * scaleH * Math.max(0.65, a) * 0.5 + 3;
    const s = key.shadow.camera;
    s.left = s.bottom = -half;
    s.right = s.top = half;
    s.updateProjectionMatrix();
    track.style.height = `${(L.scroll + 1) * h}px`;
    span = L.scroll * h;
    const e = m.path.ev,
      d = m.director,
      p = (t) => d.pAt(t);
    windows = [
      [-1, -0.5, p(e.i - 0.1), p(e.i + 0.45)],
      [p(e.catch + 0.45), p(e.wheel - 0.1), p(e.exit + 0.05), p(e.fork + 0.05)],
      [p(e.sort - 0.1), p(e.sort + 0.4), 2, 3],
    ];
    blend = [p(e.drop + 0.05), p(e.catch + 0.25), p(e.drop2 - 0.1), p(e.catch2 + 0.2)];
  }
  let blend = [0, 1, 2, 3];
  const bgc = new THREE.Color(),
    chromeBase = new THREE.Color('#f4f4f8');
  let lastInk = '',
    lastCount = -1;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'mouse') {
        mouse.tx = (e.clientX / innerWidth) * 2 - 1;
        mouse.ty = (e.clientY / innerHeight) * 2 - 1;
      }
    },
    { passive: true },
  );

  function draw(p, time, intro) {
    m.update(p, time, intro);
    m.director.apply(cam, p, scaleH, mouse.x, mouse.y);
    const { x, y } = m.director,
      tex = (2 * half) / 2048;
    const k1 = smooth(blend[0], blend[1], p),
      k2 = smooth(blend[2], blend[3], p);
    // shadow camera follows in whole texels so edges do not shimmer
    const gx = Math.round(x / tex) * tex,
      gy = Math.round(y / tex) * tex;
    key.target.position.set(gx, gy, -1);
    key.position.copy(key.target.position).addScaledVector(DIR, 30);
    wall.position.x = x;
    wall.position.y = y;
    bgc.copy(C[0].bg).lerp(C[1].bg, k1).lerp(C[2].bg, k2);
    const w = k2 > 0 ? 1 : 0;
    bgU.cA.value.copy(C[w].bg);
    bgU.cB.value.copy(C[w + 1].bg);
    sh.sA.value.copy(C[w].sh);
    sh.sB.value.copy(C[w + 1].sh);
    W2.edge.value = -0.14 + 1.28 * (w ? k2 : k1);
    mats.chrome.color.copy(chromeBase).lerp(bgc, 0.22);
    renderer.clear();
    renderer.render(bgScene, cam);
    renderer.render(scene, cam);
    // DOM
    beats.forEach((b, i) => {
      const w = windows[i],
        o = Math.min(smooth(w[0], w[1], p), 1 - smooth(w[2], w[3], p)),
        dir = p > (w[1] + w[2]) / 2 ? -1 : 1;
      const v = o.toFixed(3);
      if (b._o !== v) {
        b._o = v;
        b.style.opacity = v;
        b.style.transform = `translate3d(0,${((1 - o) * 26 * dir).toFixed(2)}px,0)`;
        b.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      }
    });
    const ink = k1 > 0.5 && k2 < 0.5 ? WORLDS[1].ink : WORLDS[0].ink;
    if (ink !== lastInk) html.style.setProperty('--ink', (lastInk = ink));
    const n = Math.round(29184 + (393836 - 29184) * smooth(m.path.ev.sort - 0.1, m.path.ev.home, m.tau));
    if (n !== lastCount) num.textContent = fmt.format((lastCount = n));
  }

  resize(true);
  await document.fonts.ready;
  // compile every shader and upload every buffer before the first visible frame
  await renderer.compileAsync(scene, cam);
  for (const p of [0, 0.2, 0.45, 0.6, 0.8, 1]) draw(p, 0, null);
  addEventListener('resize', () => resize(false));

  // scroll input: critically damped spring, exact for any frame time, so it lands on the true position
  const read = () => clamp(scrollY / span);
  let cur = read(),
    vel = 0,
    last = performance.now(),
    t0 = last,
    clock = 0,
    raf = 0,
    frozen = null;
  const OMEGA = 15;
  const step = (target, dt) => {
    const d = cur - target,
      e = Math.exp(-OMEGA * dt),
      k = (vel + OMEGA * d) * dt;
    vel = (vel - OMEGA * k) * e;
    cur = target + (d + k) * e;
    if (Math.abs(cur - target) < 1e-6 && Math.abs(vel) < 1e-6) {
      cur = target;
      vel = 0;
    }
  };
  const FALL = 0.62;
  const introAt = (t) => {
    if (t > 2.6) return null;
    const h = 15 * FALL * FALL * 1.6;
    if (t < FALL) return { y: h * (1 - (t / FALL) ** 2), c: -0.8 };
    const x = t - FALL;
    return { y: 0, c: -0.8 * Math.exp(-7 * x) * Math.cos(17 * x) };
  };
  let slow = 0,
    seen = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const gap = now - last,
      dt = Math.min(0.05, gap / 1000);
    last = now;
    clock += dt;
    // a weak GPU drops to a lower pixel ratio, but only while the page is at rest
    if (gap < 200) {
      seen++;
      if (gap > 22) slow++;
    }
    if (seen >= 90 && Math.abs(vel) < 1e-4) {
      if (slow > seen * 0.3 && maxDpr > 1) {
        maxDpr = maxDpr > 1.3 ? 1.25 : 1;
        setDpr();
      }
      slow = seen = 0;
    }
    step(read(), dt);
    const e = 1 - Math.exp(-5 * dt);
    mouse.x += (mouse.tx - mouse.x) * e;
    mouse.y += (mouse.ty - mouse.y) * e;
    draw(cur, clock, introAt((now - t0) / 1000));
  }
  const go = () => {
      if (!raf && !frozen) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    },
    stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : go()));
  t0 = performance.now();
  html.classList.add('ready');
  go();
  // for tests: freeze at an exact progress
  window.__m = {
    freeze(p, time = 3) {
      frozen = true;
      stop();
      cur = p;
      vel = 0;
      draw(p, time, null);
    },
    thaw() {
      frozen = null;
      go();
    },
    get p() {
      return cur;
    },
    get machine() {
      return m;
    },
    cam,
    renderer,
    scene,
    THREE,
    draw,
    beats: () => {
      const e = m.path.ev,
        d = m.director;
      return { intake: 0, platform: d.pAt(e.wheel + 0.35), databank: d.pAt(e.sort + 0.75), end: 1 };
    },
  };
}
if (renderer) start();
else {
  // still version: the same pictures and text, nothing moves
  html.classList.add('still');
  const fit = () => {
    html.dataset.layout = innerWidth / innerHeight < 0.85 ? 'tall' : 'wide';
  };
  fit();
  addEventListener('resize', fit);
}

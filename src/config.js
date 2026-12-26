// Shared numbers. World units: the red ball has a radius of 0.7.
export const R = 0.7; // hero ball radius
export const G = 30; // gravity, units per virtual second squared
export const WALL_Z = -3.4;
export const GAUGE = 0.7; // distance between the two rail tubes
export const TUBE = 0.125; // rail tube radius
// ball centre above the line between the tube centres, for a ball of radius r
export const seat = (r) => Math.sqrt((r + TUBE) ** 2 - (GAUGE / 2) ** 2);
export const SEAT = seat(R);

export const COLORS = {
  red: '#e01224',
  cream: '#fff1dc',
  butter: '#ffc21f',
  cobalt: '#1b46e6',
  mint: '#35c9a0',
  pink: '#ff9cc0',
  ink: '#14144a',
  orange: '#ff7a1a',
};
// background, wall shadow tint and DOM ink per world
export const WORLDS = [
  { bg: '#ffcb3d', shadow: '#8a4a00', ink: '#14144a' },
  { bg: '#1d4ff0', shadow: '#020a4d', ink: '#ffffff' },
  { bg: '#ff93b8', shadow: '#8c0f4c', ink: '#14144a' },
];
export const BIN = { w: 3.9, inner: 3.5, h: 5.2, z: 0.45, depth: 2.1 };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Track geometry: the closed centreline spline and every query the game
// needs about it — where a car is on the circuit, how far along it has
// travelled, how sharp the road ahead is, and whether a car is on asphalt.
// One job: geometry. It knows nothing about cars, laps or drawing.

import { TRACK_POINTS, TRACK_SAMPLES, ROAD_HALF_WIDTH } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor() {
    const pts = TRACK_POINTS;
    const n = pts.length;
    this.samples = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < TRACK_SAMPLES / n; j++) {
        const t = j / (TRACK_SAMPLES / n);
        this.samples.push(catmullRom(pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n], t));
      }
    }
    // Cumulative distance along the centreline, and the tangent at each sample.
    this.dist = [0];
    for (let i = 1; i <= this.samples.length; i++) {
      const a = this.samples[i - 1];
      const b = this.samples[i % this.samples.length];
      this.dist.push(this.dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    this.length = this.dist[this.samples.length];
    this.angle = this.samples.map((_, i) => {
      const a = this.samples[(i - 1 + this.samples.length) % this.samples.length];
      const b = this.samples[(i + 1) % this.samples.length];
      return Math.atan2(b[1] - a[1], b[0] - a[0]);
    });
    // Curvature per sample (signed turn rate), smoothed over neighbours:
    // the AI's braking and the curb painting both read this.
    this.curve = this.samples.map((_, i) => {
      let turn = 0;
      for (let k = -2; k <= 2; k++) {
        const a = this.angle[(i + k + this.samples.length) % this.samples.length];
        const b = this.angle[(i + k + 1 + this.samples.length) % this.samples.length];
        let d = b - a;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        turn += d;
      }
      return turn / 5;
    });
    // World bounds, for the camera and the title-screen overview.
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of this.samples) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    this.bounds = { minX, minY, maxX, maxY };
  }

  // Centreline point + tangent at distance s along the track (wraps).
  pointAt(s) {
    s = ((s % this.length) + this.length) % this.length;
    let lo = 0, hi = this.dist.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.dist[mid] <= s) lo = mid; else hi = mid;
    }
    const i = lo % this.samples.length;
    const span = this.dist[lo + 1] - this.dist[lo] || 1;
    const f = (s - this.dist[lo]) / span;
    const a = this.samples[i];
    const b = this.samples[(i + 1) % this.samples.length];
    return {
      x: a[0] + (b[0] - a[0]) * f,
      y: a[1] + (b[1] - a[1]) * f,
      angle: this.angle[i],
      index: i,
    };
  }

  // Sharpest turn magnitude within `ahead` units past distance s.
  // The AI brakes for this; a hairpin reads far sharper than a sweeper.
  maxCurveAhead(s, ahead) {
    const start = this.pointAt(s).index;
    const steps = Math.max(4, Math.round((ahead / this.length) * this.samples.length));
    let worst = 0;
    for (let k = 0; k < steps; k++) {
      worst = Math.max(worst, Math.abs(this.curve[(start + k) % this.samples.length]));
    }
    return worst;
  }

  // Nearest centreline sample to (x, y), searching a window around `hint`
  // (the caller's last index) so a full-track scan never runs per frame.
  // Returns { index, s, dist, lateral } where lateral is signed: positive
  // is to the left of the direction of travel.
  nearest(x, y, hint) {
    const n = this.samples.length;
    const window = 48;
    let best = -1, bestD2 = Infinity;
    for (let k = -window; k <= window; k++) {
      const i = (((hint + k) % n) + n) % n;
      const p = this.samples[i];
      const d2 = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    // If the window found nothing close (teleport, first frame), scan all.
    if (bestD2 > ROAD_HALF_WIDTH * ROAD_HALF_WIDTH * 9) {
      for (let i = 0; i < n; i++) {
        const p = this.samples[i];
        const d2 = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
        if (d2 < bestD2) { bestD2 = d2; best = i; }
      }
    }
    const p = this.samples[best];
    const a = this.angle[best];
    const dx = x - p[0], dy = y - p[1];
    // Lateral offset: cross product of tangent and offset vector.
    const lateral = -Math.sin(a) * dx + Math.cos(a) * dy;
    return { index: best, s: this.dist[best], dist: Math.sqrt(bestD2), lateral };
  }

  onRoad(x, y, hint) {
    return this.nearest(x, y, hint).dist <= ROAD_HALF_WIDTH;
  }
}

// Seeded random numbers (mulberry32). One job: deterministic randomness,
// so a screenshot scene or a self-test replays exactly the same every run.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pick k distinct items from an array without shuffling the caller's copy.
export function sampleDistinct(random, array, k) {
  const pool = array.slice();
  const out = [];
  while (out.length < k && pool.length > 0) {
    out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  }
  return out;
}

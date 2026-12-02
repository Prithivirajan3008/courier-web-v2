const MAX = 2 ** 32;
const K: number[] = [];
const H0: number[] = [];
(() => {
  let candidate = 2;
  let count = 0;
  while (count < 64) {
    let prime = true;
    for (let f = 2; f * f <= candidate; f++) {
      if (candidate % f === 0) {
        prime = false;
        break;
      }
    }
    if (prime) {
      if (count < 8) H0[count] = (Math.pow(candidate, 1 / 2) * MAX) | 0;
      K[count++] = (Math.pow(candidate, 1 / 3) * MAX) | 0;
    }
    candidate++;
  }
})();

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const len = bytes.length;
  const total = (((len + 8) >> 6) + 1) << 4;
  const words = new Array<number>(total).fill(0);
  for (let i = 0; i < len; i++) words[i >> 2] |= bytes[i] << (24 - (i % 4) * 8);
  words[len >> 2] |= 0x80 << (24 - (len % 4) * 8);
  words[total - 2] = Math.floor((len * 8) / MAX);
  words[total - 1] = (len * 8) | 0;

  let h = H0.slice();
  const w = new Array<number>(64);
  for (let j = 0; j < total; j += 16) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) w[i] = words[j + i];
      else {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    const v = [a, b, c, d, e, f, g, hh];
    h = h.map((x, i) => (x + v[i]) | 0);
  }
  return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

export function hashPassword(username: string, password: string): string {
  return sha256(`${username.trim().toLowerCase()}:${password}`);
}

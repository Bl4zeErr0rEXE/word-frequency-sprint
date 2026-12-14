// Fastest Top-10 Word Frequency Sprint in Node.
//
// Reads the single test file /input/<id>.in and writes the ten most
// frequent words to /output/<id>.out, one per line as "<word> <count>",
// ordered by count descending, then word ascending (byte order). With
// fewer than ten distinct words, all of them are written.
//
// Method: one pass over the raw bytes. Input bytes are lowercase a-z
// letters and whitespace (space, tab, LF, CR), so bit 6 of a byte tells
// a letter from a separator, and (byte & 31) is the letter's value 1-26.
// Each word's first twelve letters are packed into two integers, five
// bits per letter, first letter in the highest field, so the packed
// pair identifies a word of up to twelve letters exactly and compares
// in lexicographic order. Words are counted in an open-addressing hash
// table keyed by that pair (plus length, plus a full byte comparison
// for words longer than twelve letters), so no strings are built until
// the final ten lines are written. The scan runs in its own function
// with no nested closures, over a copy of the input with a sentinel
// byte at the end; extraction is a separate function that walks only
// the occupied slots.
import fs from 'node:fs';

function wordCmp(P1, P2, LEN, START, buf, a, b) {
  if (P1[a] !== P1[b]) return P1[a] < P1[b] ? -1 : 1;
  if (P2[a] !== P2[b]) return P2[a] < P2[b] ? -1 : 1;
  const la = LEN[a];
  const lb = LEN[b];
  if (la <= 12 && lb <= 12) return 0;
  const sa = START[a];
  const sb = START[b];
  const m = la < lb ? la : lb;
  for (let k = 12; k < m; k++) {
    const d = buf[sa + k] - buf[sb + k];
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return la < lb ? -1 : la > lb ? 1 : 0;
}

// Advance past the rest of a long word, four bytes at a time: a byte
// is a letter exactly when bit 6 is set, so four bytes loaded as one
// 32-bit word are all letters exactly when its four bit-6 positions
// are all set.
function skipTail(buf, i, n) {
  const limit = n - 3;
  while (i < limit) {
    const x = buf[i] | (buf[i + 1] << 8) | (buf[i + 2] << 16) | (buf[i + 3] << 24);
    if ((x & 0x40404040) !== 0x40404040) break;
    i += 4;
  }
  while (i < n && (buf[i] & 64) !== 0) i++;
  return i;
}

function scanWords(buf, n) {
  let cap = 1 << 18;
  let mask = cap - 1;
  let P1 = new Int32Array(cap);
  let P2 = new Int32Array(cap);
  let LEN = new Int32Array(cap);
  let CNT = new Int32Array(cap);
  let START = new Int32Array(cap);
  let occ = new Int32Array(cap);
  let size = 0;

  let i = 0;
  while (i < n) {
    while (i < n && (buf[i] & 64) === 0) i++;
    if (i >= n) break;
    const s = i;
    let p1 = 0;
    let p2 = 0;
    let len = 0;
    for (;;) {
      const c = buf[i];
      if ((c & 64) === 0) break;
      p1 = (p1 << 5) | (c & 31);
      i++;
      if (++len === 6) break;
    }
    if (len < 6) {
      p1 <<= 5 * (6 - len);
    } else {
      for (;;) {
        const c = buf[i];
        if ((c & 64) === 0) break;
        p2 = (p2 << 5) | (c & 31);
        i++;
        if (++len === 12) break;
      }
      if (len === 12) {
        i = skipTail(buf, i, n);
        len = i - s;
      } else if (len > 6) {
        p2 <<= 5 * (12 - len);
      }
    }

    let h = Math.imul(p1 ^ Math.imul(p2, 0x9e3779b1) ^ len, 0x85ebca6b);
    if (len > 12) {
      const mid = (len >> 1) < 12 ? 12 : len >> 1;
      h ^= buf[s + 12] | (buf[s + len - 2] << 8) | (buf[s + mid] << 16) | (buf[s + len - 1] << 24);
      h = Math.imul(h, 0x27d4eb2f);
    }
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;

    let idx = h & mask;
    for (;;) {
      const l = LEN[idx];
      if (l === 0) {
        LEN[idx] = len;
        P1[idx] = p1;
        P2[idx] = p2;
        CNT[idx] = 1;
        START[idx] = s;
        occ[size++] = idx;
        if (size * 10 > cap * 7) {
          const oP1 = P1, oP2 = P2, oLEN = LEN, oCNT = CNT, oSTART = START, oCap = cap;
          cap <<= 1;
          mask = cap - 1;
          P1 = new Int32Array(cap);
          P2 = new Int32Array(cap);
          LEN = new Int32Array(cap);
          CNT = new Int32Array(cap);
          START = new Int32Array(cap);
          occ = new Int32Array(cap);
          size = 0;
          for (let q = 0; q < oCap; q++) {
            const qlen = oLEN[q];
            if (qlen === 0) continue;
            const qp1 = oP1[q], qp2 = oP2[q], qs = oSTART[q];
            let qh = Math.imul(qp1 ^ Math.imul(qp2, 0x9e3779b1) ^ qlen, 0x85ebca6b);
            if (qlen > 12) {
              const qmid = (qlen >> 1) < 12 ? 12 : qlen >> 1;
              qh ^= buf[qs + 12] | (buf[qs + qlen - 2] << 8) | (buf[qs + qmid] << 16) | (buf[qs + qlen - 1] << 24);
              qh = Math.imul(qh, 0x27d4eb2f);
            }
            qh ^= qh >>> 16;
            qh = Math.imul(qh, 0x85ebca6b);
            qh ^= qh >>> 13;
            let qidx = qh & mask;
            while (LEN[qidx] !== 0) qidx = (qidx + 1) & mask;
            LEN[qidx] = qlen;
            P1[qidx] = qp1;
            P2[qidx] = qp2;
            CNT[qidx] = oCNT[q];
            START[qidx] = qs;
            occ[size++] = qidx;
          }
        }
        break;
      }
      if (l === len && P1[idx] === p1 && P2[idx] === p2) {
        if (len <= 12) {
          CNT[idx]++;
          break;
        }
        const o = START[idx];
        let eq = true;
        for (let k = 12; k < len; k++) {
          if (buf[o + k] !== buf[s + k]) { eq = false; break; }
        }
        if (eq) {
          CNT[idx]++;
          break;
        }
      }
      idx = (idx + 1) & mask;
    }
  }

  return { P1, P2, LEN, CNT, START, occ, size };
}

function buildOutput(buf, t) {
  const { P1, P2, LEN, CNT, START, occ, size } = t;
  const topCounts = [];
  for (let o = 0; o < size; o++) {
    const c = CNT[occ[o]];
    if (topCounts.length === 10 && c <= topCounts[9]) continue;
    let j = topCounts.length;
    topCounts.push(c);
    while (j > 0 && topCounts[j - 1] < c) {
      topCounts[j] = topCounts[j - 1];
      j--;
    }
    topCounts[j] = c;
    if (topCounts.length > 10) topCounts.length = 10;
  }
  const threshold = topCounts.length === 10 ? topCounts[9] : 0;

  let chosen;
  if (threshold === 0) {
    chosen = Array.from(occ.subarray(0, size));
    chosen.sort((a, b) => CNT[b] - CNT[a] || wordCmp(P1, P2, LEN, START, buf, a, b));
  } else {
    const above = [];
    const tiedBest = [];
    for (let o = 0; o < size; o++) {
      const slot = occ[o];
      const c = CNT[slot];
      if (c > threshold) {
        above.push(slot);
      } else if (c === threshold) {
        if (tiedBest.length === 10 && wordCmp(P1, P2, LEN, START, buf, slot, tiedBest[9]) >= 0) continue;
        let j = tiedBest.length;
        tiedBest.push(slot);
        while (j > 0 && wordCmp(P1, P2, LEN, START, buf, tiedBest[j - 1], slot) > 0) {
          tiedBest[j] = tiedBest[j - 1];
          j--;
        }
        tiedBest[j] = slot;
        if (tiedBest.length > 10) tiedBest.length = 10;
      }
    }
    above.sort((a, b) => CNT[b] - CNT[a] || wordCmp(P1, P2, LEN, START, buf, a, b));
    chosen = above.concat(tiedBest.slice(0, Math.max(0, 10 - above.length)));
  }

  let out = '';
  for (const slot of chosen) {
    out += Buffer.from(buf.buffer, START[slot], LEN[slot]).toString('latin1') + ' ' + CNT[slot] + '\n';
  }
  return out;
}

const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const names = fs.readdirSync(inputDir);
const inName = names.find((name) => name.endsWith('.in')) ?? names[0];
const raw = fs.readFileSync(inputDir + '/' + inName);
const buf = new Uint8Array(raw.length + 1);
buf.set(raw);
buf[raw.length] = 0;
const table = scanWords(buf, raw.length);
const out = buildOutput(buf, table);
fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(outputDir + '/' + inName.replace(/\.in$/, '.out'), out);

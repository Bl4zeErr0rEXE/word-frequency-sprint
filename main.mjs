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
// for words longer than twelve letters), sized from the input length,
// so no strings are built until the final ten lines are written. The
// scan runs in its own function with no nested closures, directly over
// the read buffer; extraction keeps the best ten slots in one pass
// over the occupied slots.
const fs = process.getBuiltinModule ? process.getBuiltinModule('node:fs') : (await import('node:fs')).default;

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
  let cap = 1 << 15;
  while (cap * 16 < n && cap < (1 << 19)) cap <<= 1;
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

    let h = len <= 6 ? Math.imul(p1 ^ len, 0x85ebca6b) : Math.imul(p1 ^ Math.imul(p2, 0x9e3779b1) ^ len, 0x85ebca6b);
    if (len > 12) {
      const mid = (len >> 1) < 12 ? 12 : len >> 1;
      h ^= buf[s + 12] | (buf[s + len - 2] << 8) | (buf[s + mid] << 16) | (buf[s + len - 1] << 24);
      h = Math.imul(h, 0x27d4eb2f);
    }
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
            let qh = qlen <= 6 ? Math.imul(qp1 ^ qlen, 0x85ebca6b) : Math.imul(qp1 ^ Math.imul(qp2, 0x9e3779b1) ^ qlen, 0x85ebca6b);
            if (qlen > 12) {
              const qmid = (qlen >> 1) < 12 ? 12 : qlen >> 1;
              qh ^= buf[qs + 12] | (buf[qs + qlen - 2] << 8) | (buf[qs + qmid] << 16) | (buf[qs + qlen - 1] << 24);
              qh = Math.imul(qh, 0x27d4eb2f);
            }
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
  // Single pass: keep the best ten slots ordered by count desc, word asc.
  const best = new Int32Array(10);
  let bn = 0;
  for (let o = 0; o < size; o++) {
    const slot = occ[o];
    const c = CNT[slot];
    if (bn === 10) {
      const worst = best[9];
      const wc = CNT[worst];
      if (c < wc) continue;
      if (c === wc && wordCmp(P1, P2, LEN, START, buf, slot, worst) >= 0) continue;
    }
    let j = bn < 10 ? bn++ : 9;
    while (j > 0) {
      const prev = best[j - 1];
      const pc = CNT[prev];
      if (pc > c || (pc === c && wordCmp(P1, P2, LEN, START, buf, prev, slot) < 0)) break;
      best[j] = prev;
      j--;
    }
    best[j] = slot;
  }
  let out = '';
  for (let o = 0; o < bn; o++) {
    const slot = best[o];
    out += buf.toString('latin1', START[slot], START[slot] + LEN[slot]) + ' ' + CNT[slot] + '\n';
  }
  return out;
}

const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const names = fs.readdirSync(inputDir);
const inName = names.find((name) => name.endsWith('.in')) ?? names[0];
const buf = fs.readFileSync(inputDir + '/' + inName);
const table = scanWords(buf, buf.length);
const out = buildOutput(buf, table);
const outPath = outputDir + '/' + inName.replace(/\.in$/, '.out');
try {
  fs.writeFileSync(outPath, out);
} catch {
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(outPath, out);
}

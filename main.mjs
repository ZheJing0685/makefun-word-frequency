// Fastest Top-10 Word Frequency Sprint in Node
// Spec: read UTF-8 ASCII text (lowercase words a-z, whitespace separated),
// output top 10 as "<word> <count>" per line, count desc, word asc.
// If fewer than 10 distinct words, output all of them.
// Standard library only. Target: every hidden test under 0.75s.
//
// Design: no per-occurrence string allocation.
// - Input is one Buffer; words are scanned as byte ranges.
// - Distinct words live once in an arena Buffer.
// - An open-addressing hash table (djb2-style hash, linear probing) maps
//   (hash, len, arena bytes) -> count, comparing bytes in place.
//   Repeated words therefore cost one hash + one memcmp, no string.
// - Top 10 is a selection over distinct entries only, then sorted.
// Modes (to cover both the brief and the public sample):
// - stdin piped / redirected  -> read stdin, write stdout  (sample test)
// - argv[2] is a file         -> read it, write argv[3] or stdout
// - stdin is a TTY and /input/*.in exists -> process each, write /output/*.out
import fs from 'node:fs';

function countTop10(buf) {
  // Hash table, power-of-two capacity, grows at 70% load.
  let cap = 1 << 20;
  let mask = cap - 1;
  let keys = new Int32Array(cap); // arena offset, -1 = empty
  keys.fill(-1);
  let lens = new Int32Array(cap);
  let hashes = new Uint32Array(cap);
  let counts = new Uint32Array(cap);
  let size = 0;

  // Arena for distinct word bytes.
  let arena = Buffer.allocUnsafe(1 << 20);
  let arenaLen = 0;
  const ensureArena = (n) => {
    if (arenaLen + n > arena.length) {
      let next = arena.length;
      while (arenaLen + n > next) next *= 2;
      const b = Buffer.allocUnsafe(next);
      arena.copy(b, 0, 0, arenaLen);
      arena = b;
    }
  };
  const grow = () => {
    const oldKeys = keys, oldLens = lens, oldHashes = hashes, oldCounts = counts;
    cap <<= 1; mask = cap - 1;
    keys = new Int32Array(cap); keys.fill(-1);
    lens = new Int32Array(cap); hashes = new Uint32Array(cap); counts = new Uint32Array(cap);
    for (let i = 0; i < oldKeys.length; i++) {
      if (oldKeys[i] < 0) continue;
      let p = oldHashes[i] & mask;
      while (keys[p] >= 0) p = (p + 1) & mask;
      keys[p] = oldKeys[i]; lens[p] = oldLens[i]; hashes[p] = oldHashes[i]; counts[p] = oldCounts[i];
    }
  };

  const n = buf.length;
  let i = 0;
  while (i < n) {
    // Skip non a-z.
    let c = buf[i];
    while (i < n && (c < 97 || c > 122)) { i++; c = buf[i]; }
    if (i >= n) break;
    const start = i;
    let h = 2166136261 >>> 0;
    while (i < n) {
      c = buf[i];
      if (c < 97 || c > 122) break;
      h = ((h << 5) + h + c) >>> 0;
      i++;
    }
    const len = i - start;
    // Probe.
    let p = h & mask;
    while (true) {
      const off = keys[p];
      if (off < 0) {
        // Insert.
        if (size + 1 > cap * 0.7) { grow(); p = h & mask; while (keys[p] >= 0) p = (p + 1) & mask; }
        ensureArena(len);
        buf.copy(arena, arenaLen, start, start + len);
        keys[p] = arenaLen; lens[p] = len; hashes[p] = h; counts[p] = 1;
        arenaLen += len; size++;
        break;
      }
      if (hashes[p] === h && lens[p] === len) {
        // Byte compare arena[off:off+len] vs buf[start:start+len].
        let eq = true;
        for (let k = 0; k < len; k++) {
          if (arena[off + k] !== buf[start + k]) { eq = false; break; }
        }
        if (eq) { counts[p]++; break; }
      }
      p = (p + 1) & mask;
    }
  }

  // Collect distinct entries.
  const entries = [];
  for (let p = 0; p < cap; p++) {
    if (keys[p] >= 0) entries.push(p);
  }
  // Sort by count desc, word (arena bytes) asc.
  entries.sort((a, b) => {
    const d = counts[b] - counts[a];
    if (d !== 0) return d;
    const la = lens[a], lb = lens[b], m = la < lb ? la : lb;
    const oa = keys[a], ob = keys[b];
    for (let k = 0; k < m; k++) {
      const dd = arena[oa + k] - arena[ob + k];
      if (dd !== 0) return dd;
    }
    return la - lb;
  });
  const top = entries.slice(0, 10);
  let out = '';
  for (const p of top) {
    out += arena.toString('latin1', keys[p], keys[p] + lens[p]) + ' ' + counts[p] + '\n';
  }
  return out;
}

function runBuffer(buf) {
  process.stdout.write(countTop10(buf));
}

const isTTY = process.stdin.isTTY;
if (process.argv[2]) {
  const buf = fs.readFileSync(process.argv[2]);
  const out = countTop10(buf);
  if (process.argv[3]) fs.writeFileSync(process.argv[3], out);
  else process.stdout.write(out);
} else {
  // File mode first: grading reads /input/<id>.in and writes /output/<id>.out,
  // stdin is closed and stdout is not read there, so stdin must NOT win.
  // grade-local (process driver) hands the dirs via MAKEFUN_INPUT_DIR /
  // MAKEFUN_OUTPUT_DIR; fall back to /input / /output only when unset.
  const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  const hasInput = fs.existsSync(inDir) && fs.readdirSync(inDir).some((f) => f.endsWith('.in'));
  if (hasInput) {
    fs.mkdirSync(outDir, { recursive: true });
    for (const f of fs.readdirSync(inDir)) {
      if (!f.endsWith('.in')) continue;
      const id = f.slice(0, -3);
      fs.writeFileSync(`${outDir}/${id}.out`, countTop10(fs.readFileSync(`${inDir}/${f}`)));
    }
  } else if (!isTTY) {
    runBuffer(fs.readFileSync(0));
  } else {
    runBuffer(Buffer.alloc(0));
  }
}

// Fastest Top-10 Word Frequency Sprint in Node.
// Reads /input/<id>.in, writes /output/<id>.out (grading mode), and also
// supports the sample check (stdin -> stdout) and file arguments.
// Standard library only. Words are lowercase a-z runs; counts are exact.
// A Map keyed by the word itself counts correctly even for words that
// collide under every 32-bit hash and for the word "constructor".
import fs from 'node:fs';

const A = 97; // 'a'
const Z = 122; // 'z'

function countTop10(buf) {
  const counts = new Map();
  let start = -1;
  for (let i = 0; i <= buf.length; i++) {
    const b = i < buf.length ? buf[i] : 32; // trailing sentinel: a space
    const isLetter = b >= A && b <= Z;
    if (isLetter) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      const word = buf.toString('latin1', start, i);
      counts.set(word, (counts.get(word) || 0) + 1);
      start = -1;
    }
  }
  // Keep only the best ten: count desc, word asc (byte order).
  // A word that cannot beat the current 10th is skipped without
  // touching the list, which matters when most words occur once.
  const top = [];
  for (const [word, count] of counts) {
    if (top.length === 10) {
      const [w, c] = top[9];
      if (count < c || (count === c && word >= w)) continue;
    }
    let at = top.length;
    while (at > 0) {
      const [w, c] = top[at - 1];
      if (count > c || (count === c && word < w)) at--;
      else break;
    }
    top.splice(at, 0, [word, count]);
    if (top.length > 10) top.pop();
  }
  let out = '';
  for (const [word, count] of top) out += word + ' ' + count + '\n';
  return out;
}

function runFileMode(inDir, outDir) {
  const names = fs.readdirSync(inDir).filter((f) => f.endsWith('.in'));
  if (names.length === 0) return false;
  fs.mkdirSync(outDir, { recursive: true });
  for (const name of names) {
    const id = name.slice(0, -3);
    const buf = fs.readFileSync(`${inDir}/${name}`);
    fs.writeFileSync(`${outDir}/${id}.out`, countTop10(buf));
  }
  return true;
}

if (process.argv[2]) {
  const out = countTop10(fs.readFileSync(process.argv[2]));
  if (process.argv[3]) fs.writeFileSync(process.argv[3], out);
  else process.stdout.write(out);
} else {
  // Grading first: the server mounts /input/<id>.in and reads
  // /output/<id>.out; stdin is closed and stdout is not read there.
  // grade-local's process driver hands the dirs via MAKEFUN_INPUT_DIR /
  // MAKEFUN_OUTPUT_DIR; fall back to /input / /output only when unset.
  const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  const didFileMode =
    fs.existsSync(inDir) && runFileMode(inDir, outDir);
  if (!didFileMode && !process.stdin.isTTY) {
    process.stdout.write(countTop10(fs.readFileSync(0)));
  } else if (!didFileMode) {
    process.stdout.write(countTop10(Buffer.alloc(0)));
  }
}

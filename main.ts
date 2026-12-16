import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

// Latin-1 view of the bytes: one byte is one char, so every non-ASCII
// UTF-8 byte passes through unchanged and the ASCII-only patterns
// behave exactly as they do on the decoded text.
//
// Keys and emails are found in one building pass. That is exact, not
// an approximation of the brief's pass order: a key match contains no
// '@', and the '[KEY]' written for it is bracketed, so no email match
// in the key-replaced text can cross a key replacement ('[' and ']'
// are in neither the local nor the domain character set). Every email
// therefore lies wholly inside a segment of original text between key
// matches, and scanning those segments for emails gives the same
// matches as scanning the whole key-replaced text. Cards then run as
// one regex replace over the result, as in the brief.
//
// Email scanning is anchored on '@' (indexOf) instead of letting a
// regex try a local part at every position: expand left over the
// local set, expand right over the domain set, then take the last
// dot in the domain run that is followed by at least two letters,
// which is where the greedy domain part backtracks to. Keys are
// anchored on '_' the same way. The next '@' found past a segment is
// cached for the following segment, so '@'-sparse stretches between
// many keys are not rescanned.
const LOCAL = new Uint8Array(256);
const DOMAIN = new Uint8Array(256);
const KEYC = new Uint8Array(256);
const LETTER = new Uint8Array(256);
for (let c = 48; c <= 57; c++) LOCAL[c] = DOMAIN[c] = KEYC[c] = 1;
for (let c = 65; c <= 90; c++) LOCAL[c] = DOMAIN[c] = KEYC[c] = LETTER[c] = 1;
for (let c = 97; c <= 122; c++) LOCAL[c] = DOMAIN[c] = KEYC[c] = LETTER[c] = 1;
LOCAL[46] = LOCAL[95] = LOCAL[37] = LOCAL[43] = LOCAL[45] = 1; // . _ % + -
DOMAIN[46] = DOMAIN[45] = 1; // . -
KEYC[95] = KEYC[45] = 1; // _ -

function emailSeg(s, x, y, parts, st) {
  let l = x;
  let p = x;
  for (;;) {
    const at = st.nextAt >= p ? st.nextAt : s.indexOf('@', p);
    if (at < 0 || at >= y) { st.nextAt = at; break; }
    let L = at;
    while (L > p && LOCAL[s.charCodeAt(L - 1)]) L--;
    if (L === at) { p = at + 1; st.nextAt = -2; continue; }
    let e = at + 1;
    while (e < y && DOMAIN[s.charCodeAt(e)]) e++;
    let end = -1;
    for (let q = e - 1; q >= at + 2; q--) {
      if (s.charCodeAt(q) === 46 && LETTER[s.charCodeAt(q + 1)] && LETTER[s.charCodeAt(q + 2)]) {
        end = q + 3;
        while (end < y && LETTER[s.charCodeAt(end)]) end++;
        break;
      }
    }
    if (end < 0) { p = at + 1; st.nextAt = -2; continue; }
    parts.push(s.slice(l, L), '[EMAIL]');
    l = end;
    p = end;
    st.nextAt = -2;
  }
  if (l < y) parts.push(s.slice(l, y));
}

function redact(s) {
  const parts = [];
  const st = { nextAt: -2 };
  const n = s.length;
  let last = 0;
  let pos = 0;
  for (;;) {
    const i = s.indexOf('_', pos);
    if (i < 0) break;
    let start = -1;
    if (i >= 2 && s.charCodeAt(i - 1) === 107 &&
        (s.charCodeAt(i - 2) === 115 || s.charCodeAt(i - 2) === 112)) {
      start = i - 2; // sk_ or pk_
    } else if (i >= 3 && s.charCodeAt(i - 1) === 107 &&
               s.charCodeAt(i - 2) === 102 && s.charCodeAt(i - 3) === 109) {
      start = i - 3; // mfk_
    }
    if (start < 0 || start < last) { pos = i + 1; continue; }
    let e = i + 1;
    while (e < n && KEYC[s.charCodeAt(e)]) e++;
    if (e - i < 13) { pos = i + 1; continue; }
    emailSeg(s, last, start, parts, st);
    parts.push('[KEY]');
    last = e;
    pos = e;
  }
  emailSeg(s, last, n, parts, st);
  return parts.join('').replace(
    /\b\d\d\d\d[- ]?\d\d\d\d[- ]?\d\d\d\d[- ]?\d\d\d\d\b/g, '[CARD]');
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const text = readFileSync(inDir + '/' + name, 'latin1');
const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync(outDir + '/' + outName, redact(text), 'latin1');

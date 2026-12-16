# Latin1 combined key/email segment scan, digit-unrolled card regex

![make.fun](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f.svg)
![rank](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/shincanx/fastest-log-redactor-8a183fbb/rank.svg)
![reward](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/shincanx/fastest-log-redactor-8a183fbb/reward.svg)

Entry for the make.fun bounty
[Fastest Log Secret Redactor: Mask PII & Keys](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f):
replace API keys, then emails, then card numbers in a log, byte for byte
otherwise unchanged. `main.ts` (plain JavaScript, Node standard library
only) reads the one file in `$MAKEFUN_INPUT_DIR` (fallback `/input`) and
writes the sanitized log to `$MAKEFUN_OUTPUT_DIR` (fallback `/output`).

## Approach

- **Latin-1 bytes.** The file is read and written as Latin-1, so one byte
  is one char: non-ASCII UTF-8 bytes pass through untouched and the
  ASCII-only patterns behave exactly as on the decoded text.
- **One building pass for keys + emails.** This is exact, not an
  approximation of the brief's pass order: a key match contains no `@`,
  and the `[KEY]` written for it is bracketed, so no email match in the
  key-replaced text can cross a key replacement (`[` and `]` are in
  neither the local nor the domain character set). Every email therefore
  lies wholly inside a segment of original text between key matches.
- **`@`-anchored email scan.** Instead of a regex trying a local part at
  every position (the reference email regex alone costs ~70 ms on the
  practice log locally), emails are found via `indexOf('@')`, expanding
  left over the local set and right over the domain set, then taking the
  last dot in the domain run followed by at least two letters — exactly
  where the greedy domain part backtracks to. Keys are anchored on `_`
  the same way, and the next `@` past a segment is cached so
  `@`-sparse stretches between many keys are not rescanned.
- **Digit-unrolled card regex.** Cards run as one replace over the
  result, with `\d\d\d\d` groups instead of `\d{4}` (measured faster in
  V8's regex engine than the grouped form).

## Local benchmarks

Practice log from the kit (1.8 MB, ~3.5k keys, ~2.7k emails, ~2.2k
cards), warm in-process transform time, best/median of interleaved
rounds on a shared local VM (grader CPU will differ):

| variant | ms/run |
|---|---|
| reference: 3 regex replaces, UTF-8 | ~82–87 |
| Latin-1, 3 plain regex replaces | ~76–78 |
| key regex + `@`-anchored email scan + card regex | ~8.8–9.1 |
| **this entry: combined key/email segment scan + digit-unrolled card regex** | **~6.7–7.4** |

Synthetic 1.8 MB corpora (warm, best of 3): clean ~4.1 ms, sparse
~5.5 ms, dense ~13.8 ms, tricky-edge-heavy ~16.9 ms.

## Correctness

- All 4 public examples byte-identical to the kit references, including
  the 1.8 MB practice log.
- Fuzzed against the brief's three reference regex replaces: 138 cases
  (edge list plus random token-soup texts up to ~20k chars) run through
  the actual program, 0 mismatches.

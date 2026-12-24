// Whitespace Squeezer
//
// Usage: node main.ts <path-to-utf8-text-file>
//
// Writes the normalized text to stdout, byte-exact:
//   - every run of consecutive spaces/tabs collapses to a single space
//   - each line is trimmed (no leading or trailing whitespace)
//   - empty lines stay empty
//   - line structure is unchanged: newlines are neither added nor removed,
//     and no trailing newline is added when the input lacks one
//
// How it works — one in-place byte-compaction pass over the file buffer.
//
// The input is UTF-8, and that is what makes a pure byte pass exact: every
// byte of a multibyte UTF-8 sequence is >= 0x80, so no byte of a non-ASCII
// character can ever be mistaken for space (0x20), tab (0x09), carriage
// return (0x0D) or newline (0x0A). Non-ASCII text is copied through
// untouched, byte for byte, without ever being decoded.
//
// State machine (st):
//   0 = at the start of a line, no content seen yet on this line
//   1 = inside line content
//   2 = a whitespace run has been seen after content on this line; whether
//       it becomes a single space depends on what follows it
//
// A whitespace run is never written out when it is seen. It only turns into
// one space (state 2 -> content) if more content follows on the same line.
// If a newline or EOF follows instead, the run was trailing whitespace and
// simply vanishes; a run in state 0 was leading whitespace and also
// vanishes. That deferred decision is what makes trimming free: there is
// never a written byte that has to be taken back.
//
// Invariant: w <= r at all times (output is never longer than the input
// consumed so far), so compacting in place can never overwrite a byte that
// has not been read yet. While w === r nothing has been removed yet and the
// content loop only scans, writing nothing at all — already-normalized
// stretches (including single spaces between words, which keep w === r)
// cost a scan and zero stores.
//
// Decisions on bytes outside the spec's core:
//   - '\r' (0x0D) is treated as part of a whitespace run, like space/tab.
//     The spec says line endings are already '\n', so a '\r' should not
//     appear; if CRLF input shows up anyway, the '\r' is trailing
//     whitespace and is dropped, yielding clean '\n' endings. A lone '\r'
//     between words collapses with its run to a single space.
//   - Other control bytes (NUL, '\v', '\f', ...) and every byte >= 0x80
//     (including the bytes of a UTF-8 BOM or a non-breaking space) are
//     content: they are preserved exactly and they make their line
//     non-empty. Only space and tab are squeezed, per spec.

import { readFileSync, writeSync } from "node:fs";

const path = process.argv[2];
if (path === undefined || process.argv.length !== 3) {
  process.stderr.write("usage: node main.ts <file>\n");
  process.exit(2);
}

const buf = readFileSync(path);
const n = buf.length;
let w = 0; // write index into buf (compacted output is buf[0..w))
let r = 0; // read index into buf
let st = 0; // 0 = line start, 1 = in content, 2 = pending whitespace run

while (r < n) {
  const b = buf[r];
  if (b > 32) {
    // Content run: printable ASCII plus every byte >= 0x80 (UTF-8
    // multibyte). Runs until the next byte <= 32.
    if (st === 2) buf[w++] = 32; // pending run becomes exactly one space
    st = 1;
    if (w === r) {
      // Nothing removed yet: output already equals input here, just scan.
      do {
        r++;
      } while (r < n && buf[r] > 32);
      w = r;
    } else {
      do {
        buf[w++] = buf[r++];
      } while (r < n && buf[r] > 32);
    }
  } else if (b === 10) {
    // Newline: always preserved, exactly where it was. Any pending run
    // before it was trailing whitespace and is dropped by not writing it.
    buf[w++] = 10;
    r++;
    st = 0;
  } else if (b === 32 || b === 9 || b === 13) {
    // Whitespace run (space / tab / CR): skip it whole. It is remembered
    // only as state 2, and only if the line already has content.
    do {
      r++;
    } while (r < n && (buf[r] === 32 || buf[r] === 9 || buf[r] === 13));
    if (st === 1) st = 2;
  } else {
    // Remaining control byte (b < 32, not tab/CR/LF): content, kept as-is.
    if (st === 2) buf[w++] = 32;
    buf[w++] = b;
    r++;
    st = 1;
  }
}
// EOF: a pending run (st === 2) was trailing whitespace; nothing to flush.
// No trailing newline is added: the output ends exactly where the last
// content byte or newline ended.

// One synchronous write of the compacted slice; loop only if the OS
// accepts a partial write (possible on pipes).
let off = 0;
while (off < w) {
  off += writeSync(1, buf, off, w - off);
}

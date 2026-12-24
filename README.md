# Whitespace Squeezer

[![make.fun entry](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36) [![rank](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/zalana28/whitespace-squeezer-1813-entry/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36) [![reward](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36?utm_source=github&utm_medium=readme&utm_campaign=whitespace-squeezer-1813-entry)

A fast whitespace normalizer for UTF-8 text files, built for the
[make.fun Whitespace Squeezer bounty](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)
(fastest correct entry wins).

## Usage

```sh
node main.ts <file>
```

Takes exactly one argument — the path to a UTF-8 text file (0 B to 50 MB,
line endings already `\n`) — and writes the normalized text to stdout:

- every run of consecutive spaces/tabs collapses to a single space
- each line is trimmed (no leading or trailing whitespace)
- empty lines stay empty
- line structure is unchanged: newlines are neither added nor removed,
  and no trailing newline is added when the input lacks one

Example:

```console
$ printf '  hello   \t world  \n\t\n  foo\tbar' > in.txt
$ node main.ts in.txt | cat -A
hello world$
$
foo bar
```

(Note the last line has no trailing newline, exactly like the input.)

## How it works

One in-place byte-compaction pass over the file buffer — no decoding, no
string building, no second allocation. UTF-8 makes this exact: every byte
of a multibyte sequence is `>= 0x80`, so it can never be mistaken for
space, tab, CR or LF, and non-ASCII text passes through byte-for-byte.

A three-state machine (line start / in content / pending whitespace run)
defers the decision on each whitespace run: the run becomes a single space
only if more content follows on the same line, and vanishes if a newline
or EOF follows (trailing whitespace) — leading runs vanish the same way,
so trimming costs nothing. The write index never passes the read index,
so compacting in place never overwrites unread input; while the two are
still in sync (nothing removed yet), the content loop only scans and
stores nothing at all.

Edge decisions, documented in `main.ts`: a stray `\r` is treated as part
of a whitespace run (CRLF input comes out with clean `\n` endings); other
control bytes and non-breaking spaces are content and are preserved
exactly — only space and tab are squeezed.

Standard library only, no network, deterministic.

## License

MIT — see [LICENSE](LICENSE).

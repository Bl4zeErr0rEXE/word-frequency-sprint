# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/Bl4zeErr0rEXE/word-frequency-sprint/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/Bl4zeErr0rEXE/word-frequency-sprint/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the make.fun bounty
[Fastest Top-10 Word Frequency Sprint in Node](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
($2 prize, 3 places paid, free entry, ends Friday 18 December 2026, 09:00 WIB).

## What it does

`main.ts` (run as `node main.ts` on Node.js 22, standard library only)
reads the test text from `/input/<id>.in` and writes the ten most
frequent words to `/output/<id>.out`, one per line as `<word> <count>`,
ordered by count descending, then word ascending. With fewer than ten
distinct words it writes all of them.

## How it works

One pass over the raw bytes. Input bytes are lowercase a-z letters and
whitespace, so bit 6 of a byte tells a letter from a separator and
`byte & 31` is the letter's value 1-26. Each word's first twelve
letters are packed into two integers, five bits per letter with the
first letter in the highest field, so the packed pair identifies a word
of up to twelve letters exactly and compares in lexicographic order.
Words are counted in an open-addressing hash table keyed by that pair
(plus length, plus a full byte comparison for words longer than twelve
letters), so no strings are built until the final ten lines are
written. The top ten are then picked by count, with ties broken by the
packed word order.

Run it:

```sh
node main.ts
```

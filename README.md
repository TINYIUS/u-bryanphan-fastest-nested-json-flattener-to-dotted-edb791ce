# Fastest Nested JSON Flattener to Dotted CSV

[![make.fun bounty](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/c/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/TINYIUS/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/rank.svg)](https://make.fun/c/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/TINYIUS/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/reward.svg)](https://make.fun/c/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Entry for the make.fun bounty "Fastest Nested JSON Flattener to Dotted
CSV": read the single `/input/<id>.in` file (a JSON array of objects) and
write `/output/<id>.out` as a CSV table whose columns are the flattened
dotted key paths (`user.name`, `a.b.c`), sorted in JavaScript's default
string order, one row per input object in input order. Arrays stay compact
JSON text, null and missing fields are empty cells, and a field is quoted
exactly when it holds a comma, a double quote, LF or CR (inner quotes
doubled); every line ends with one LF.

## Approach

One `JSON.parse`, then a recursive walk per row. Distinct key paths are
cached as nodes in a trie keyed by the short key at each level, so
flattening never rebuilds or re-hashes a full dotted name per cell; each
node caches its column index once the path is first seen holding a leaf
value, and a null-prototype registry makes names like `__proto__` and
`constructor` ordinary columns while a dotted key and the same nested path
share one column. Cells are stored already CSV-escaped in one flat
`[columnIndex, cell, ...]` array per row, with null, missing and
empty-string cells omitted. After the header sort (default UTF-16 order)
maps first-seen indexes to sorted positions, output is written in joined
chunks: sparse tables emit runs of commas for the empty stretches, dense
tables fill a reusable cell array and join it.

Run with Node.js 22: `node main.ts` (reads `/input`, writes `/output`;
`MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` override the directories).

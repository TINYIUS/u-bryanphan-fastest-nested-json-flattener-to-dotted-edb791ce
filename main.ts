// Nested JSON -> dotted-path CSV flattener.
//
// Input:  one file in $MAKEFUN_INPUT_DIR (default /input) holding a JSON
//         array of row objects.
// Output: <id>.out in $MAKEFUN_OUTPUT_DIR (default /output): a header line
//         of every dotted leaf path seen anywhere, sorted in UTF-16
//         code-unit order, then one CSV line per input row.
//
// Leaf rules: nested plain objects recurse (keys joined with '.'); arrays
// are cells holding compact JSON text; null and "" render as empty cells;
// numbers/booleans render via String(). A path that is an object in one
// row and a leaf in another still gets its own column. Cells containing a
// comma, quote, CR or LF are quoted, doubling inner quotes.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const entryName = readdirSync(inputDir)[0];
const records = JSON.parse(readFileSync(`${inputDir}/${entryName}`, 'utf8'));

// Quote a cell only when CSV syntax forces it.
function csvCell(text) {
  const needs =
    text.includes(',') ||
    text.includes('"') ||
    text.includes('\n') ||
    text.includes('\r');
  if (!needs) return text;
  return '"' + text.split('"').join('""') + '"';
}

// Path trie: every distinct key path is materialised once as a node, so a
// row walk is one Map lookup per nesting level instead of rebuilding and
// re-hashing the whole dotted label for each cell. `column` stays -1 until
// the path first shows up holding a leaf value, at which point the label
// joins the column registry (first-seen order; sorting happens later).
const columnsByLabel = new Map();
const columnLabels = [];
const trieRoot = { children: new Map(), label: '', column: -1 };

function columnFor(node) {
  if (node.column >= 0) return node.column;
  let index = columnsByLabel.get(node.label);
  if (index === undefined) {
    index = columnLabels.length;
    columnsByLabel.set(node.label, index);
    columnLabels.push(node.label);
  }
  node.column = index;
  return index;
}

// Flattened rows are kept as flat [column, renderedCell, column, ...]
// lists; absent, null and empty-string cells simply never get stored.
const flatRows = new Array(records.length);
let storedCells = 0;

function flatten(value, node, sink) {
  for (const key of Object.keys(value)) {
    let child = node.children.get(key);
    if (child === undefined) {
      child = {
        children: new Map(),
        label: node === trieRoot ? key : `${node.label}.${key}`,
        column: -1,
      };
      node.children.set(key, child);
    }
    const field = value[key];
    if (field !== null && typeof field === 'object' && !Array.isArray(field)) {
      flatten(field, child, sink);
    } else if (Array.isArray(field)) {
      sink.push(columnFor(child), csvCell(JSON.stringify(field)));
      storedCells += 1;
    } else if (field === null || field === '') {
      columnFor(child); // column exists even though this cell is blank
    } else if (typeof field === 'string') {
      sink.push(columnFor(child), csvCell(field));
      storedCells += 1;
    } else {
      // number | boolean: String() matches JSON spelling (1e+21, -0 -> 0)
      sink.push(columnFor(child), String(field));
      storedCells += 1;
    }
  }
}

for (let r = 0; r < records.length; r += 1) {
  const sink = [];
  flatRows[r] = sink;
  flatten(records[r], trieRoot, sink);
}

// Header order is the labels sorted with the default comparator, which is
// UTF-16 code-unit order. `position` maps first-seen index -> output slot.
const sortedLabels = [...columnLabels].sort();
const width = sortedLabels.length;
const position = new Array(width);
const headerCells = new Array(width);
for (let slot = 0; slot < width; slot += 1) {
  position[columnsByLabel.get(sortedLabels[slot])] = slot;
  headerCells[slot] = csvCell(sortedLabels[slot]);
}

const lines = [headerCells.join(',')];
const sparse = width > 0 && storedCells < flatRows.length * width * 0.35;

if (sparse) {
  // Mostly-empty table: place each stored cell by emitting comma runs for
  // the gaps rather than allocating a full-width array per row.
  for (const sink of flatRows) {
    const placed = [];
    for (let t = 0; t < sink.length; t += 2) {
      placed.push([position[sink[t]], sink[t + 1]]);
    }
    placed.sort((a, b) => a[0] - b[0]);
    let line = '';
    let cursor = 0; // slots before cursor are already written
    for (const [slot, text] of placed) {
      // Leading gaps are bare commas; after a written cell one extra
      // comma separates it from whatever follows.
      line += ','.repeat(slot - cursor + (cursor === 0 ? 0 : 1)) + text;
      cursor = slot + 1;
    }
    line += ','.repeat(cursor === 0 ? width - 1 : width - cursor);
    lines.push(line);
  }
} else {
  const cells = new Array(width);
  for (const sink of flatRows) {
    cells.fill('');
    for (let t = 0; t < sink.length; t += 2) {
      cells[position[sink[t]]] = sink[t + 1];
    }
    lines.push(cells.join(','));
  }
}

const outName = entryName.endsWith('.in')
  ? entryName.slice(0, -3) + '.out'
  : entryName + '.out';
writeFileSync(`${outputDir}/${outName}`, lines.join('\n') + '\n');

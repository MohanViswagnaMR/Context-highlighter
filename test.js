import assert from 'node:assert/strict';
import { parseNav, activeIndex, findQuote, indexItems } from './public/nav.js';

const nav = parseNav(`# Navigation
| time | pdf | page | quote | topic |
|---|---|---|---|---|
| 01:30 | b.pdf | 4 | Rows and columns. | Two |
| 00:00 | a.pdf | 1 | Hello | One |
| 1:00:05 | a.pdf | 9 | | Three |`);
assert.equal(nav.length, 3);
assert.equal(nav[0].section, ''); // the section column is optional
assert.equal(parseNav('| 00:05 | a.pdf | 1 | q | t | Basics |')[0].section, 'Basics');
assert.deepEqual(nav.map(e => e.t), [0, 90, 3605]);
assert.deepEqual([nav[1].pdf, nav[1].page, nav[1].quote, nav[1].topic], ['b.pdf', 4, 'Rows and columns.', 'Two']);
assert.equal(nav[2].quote, '');
assert.equal(nav[2].topic, 'Three');

assert.equal(activeIndex(nav, 89), 0);
assert.equal(activeIndex(nav, 90), 1);
assert.equal(activeIndex(nav, 99999), 2);
assert.equal(activeIndex([], 5), -1);

// Quote spans three text runs, with a hyphenated line break, a ligature, other case and punctuation.
const page = indexItems([{ str: 'Intro. A struc-' }, { str: 'tured database stores' }, { str: 'data in ﬁxed tables.' }]);
assert.deepEqual(findQuote(page, 'a Structured database stores data in fixed'), [
  { item: 0, from: 7, to: 14 },
  { item: 1, from: 0, to: 21 },
  { item: 2, from: 0, to: 12 },
]);
assert.equal(findQuote(page, 'not in the page'), null);
assert.equal(findQuote(page, '...'), null);
assert.deepEqual(findQuote(indexItems([{ str: 'డేటాబేస్ నిర్మాణం' }]), 'నిర్మాణం'), [{ item: 0, from: 9, to: 17 }]);

// Fuzzy: the AI changed the middle of the quote, or cut it short with "...".
const long = indexItems([{ str: 'Before. Structured databases store data in tables with fixed columns. Each row is one record and every column has a type. After.' }]);
const changed = 'Structured databases store data in TABLES that have fixed columns. Each row is one record and every column has a type.';
assert.equal(findQuote(long, changed), null);
assert.deepEqual(findQuote(long, changed, true), [{ item: 0, from: 8, to: 120 }]);
const cut = 'Structured databases store data in tables ... and every column has a type.';
assert.deepEqual(findQuote(long, cut, true), [{ item: 0, from: 8, to: 120 }]);
assert.equal(findQuote(long, 'A completely different sentence that is long enough to have two anchors in it.', true), null);


// zip: one stored and one deflated file in a folder, plus clutter that must be skipped
{
  const { unzip } = await import('./public/zip.js');
  const { deflateRawSync } = await import('node:zlib');
  const u16 = n => Buffer.from([n & 255, n >> 8]), u32 = n => Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24]);
  const parts = [], dir = [];
  let at = 0;
  for (const [path, text, method] of [['pack/navigation.md', '| 00:00 | a.pdf | 1 | q | t |', 0], ['pack/docs/a.pdf', 'x'.repeat(5000), 8], ['__MACOSX/pack/._a.pdf', 'junk', 0], ['pack/', '', 0]]) {
    const raw = Buffer.from(text), data = method ? deflateRawSync(raw) : raw, name = Buffer.from(path);
    const common = Buffer.concat([u16(20), u16(0), u16(method), u32(0), u32(0), u32(data.length), u32(raw.length), u16(name.length), u16(0)]);
    parts.push(Buffer.concat([u32(0x04034b50), common, name, data]));
    dir.push(Buffer.concat([u32(0x02014b50), u16(20), common, u16(0), u16(0), u16(0), u32(0), u32(at), name]));
    at += parts.at(-1).length;
  }
  const cd = Buffer.concat(dir);
  const zip = new Blob([...parts, cd, u32(0x06054b50), u16(0), u16(0), u16(dir.length), u16(dir.length), u32(cd.length), u32(at), u16(0)]);
  const files = await unzip(zip);
  assert.deepEqual(files.map(f => f.name), ['navigation.md', 'a.pdf']);
  assert.equal(await (await files[0].blob()).text(), '| 00:00 | a.pdf | 1 | q | t |');
  assert.equal(await (await files[1].blob()).text(), 'x'.repeat(5000));
  await assert.rejects(unzip(new Blob(['not a zip'])), /not a zip/);
}

console.log('ok');

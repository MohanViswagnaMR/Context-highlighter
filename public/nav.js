// Pure logic shared by the page and test.js: no DOM in here.

const toSec = t => t.split(':').reduce((s, n) => s * 60 + +n, 0);

// navigation.md rows: | time | pdf | page | quote | topic |  (header and other lines are skipped)
export function parseNav(text) {
  return text.split('\n')
    .map(l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()))
    .filter(c => c.length >= 3 && /^\d+(:\d\d){1,2}$/.test(c[0]))
    .map(c => ({ t: toSec(c[0]), time: c[0], pdf: c[1], page: +c[2] || 1, quote: c[3] || '', topic: c[4] || '', section: c[5] || '' }))
    .sort((a, b) => a.t - b.t);
}

// Index of the row that is active at `sec`, or -1 before the first row.
export function activeIndex(nav, sec) {
  let i = -1;
  while (i + 1 < nav.length && nav[i + 1].t <= sec) i++;
  return i;
}

// Text is compared on letters and digits only, so line breaks, hyphenation,
// spacing, punctuation, ligatures and upper/lower case never block a match.
const KEEP = /[\p{L}\p{N}\p{M}]/u;
function squash(str, each) {
  let k = 0;
  for (const ch of str) {
    for (const c of ch.normalize('NFKC').toLowerCase()) if (KEEP.test(c)) each(c, k, k + ch.length);
    k += ch.length;
  }
}

// Build the searchable text of one page from its pdf.js text items ({ str }).
// map[k] says which item, and which characters of it, squashed character k came from.
export function indexItems(items) {
  let hay = '';
  const map = [];
  items.forEach((it, i) => squash(it.str || '', (c, from, to) => {
    hay += c;
    for (let u = 0; u < c.length; u++) map.push([i, from, to]);
  }));
  return { hay, map };
}

const ANCHOR = 24; // letters at each end of a quote that must match when the whole quote does not

// Returns [{ item, from, to }] (character ranges inside each item to highlight), or null.
// fuzzy: when the whole quote is not on the page, accept a passage that starts and/or ends
// like the quote. This covers quotes an AI shortened with "..." or changed in the middle.
// ponytail: anchors only; use real edit-distance matching if quotes drift at both ends.
export function findQuote({ hay, map }, quote, fuzzy = false) {
  const sq = text => { let o = ''; squash(text, c => { o += c; }); return o; };
  const needle = sq(quote);
  if (!needle) return null;
  let at = hay.indexOf(needle), end = at + needle.length;
  if (at < 0) {
    if (!fuzzy) return null;
    // A quote cut with "..." is matched on the text before the first cut and after the last one.
    const parts = quote.split(/\.{3,}|…/).map(sq).filter(Boolean), cut = parts.length > 1;
    const head = cut ? parts[0] : needle.slice(0, ANCHOR), tail = cut ? parts[parts.length - 1] : needle.slice(-ANCHOR);
    if (head.length < 12 || tail.length < 12 || (!cut && needle.length < ANCHOR * 2)) return null;
    const a = hay.indexOf(head), b = hay.indexOf(tail, a < 0 ? 0 : a + head.length);
    if (a >= 0 && b >= 0 && b + tail.length - a <= needle.length * 4) { at = a; end = b + tail.length; }
    else if (a >= 0) { at = a; end = Math.min(hay.length, a + (cut ? head.length : needle.length)); }
    else if (b >= 0) { end = b + tail.length; at = Math.max(0, end - (cut ? tail.length : needle.length)); }
    else return null;
  }
  const out = [];
  for (let j = at; j < end; j++) {
    const [item, from, to] = map[j], last = out[out.length - 1];
    if (last && last.item === item) last.to = to;
    else out.push({ item, from, to });
  }
  return out;
}

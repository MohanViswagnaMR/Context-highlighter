// Reads a .zip in the browser (and in Node, for the test): lists the files and unpacks them one at a time.
// ponytail: no zip64 (archives or files over 4 GB) and no password-protected zips; add them when someone needs them.
export async function unzip(blob) {
  const view = async (from, to) => new DataView(await blob.slice(from, to).arrayBuffer());
  const tail = await view(Math.max(0, blob.size - 65557), blob.size); // the directory's address is at the very end
  let p = tail.byteLength - 22;
  while (p >= 0 && tail.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw new Error('This is not a zip file.');
  const count = tail.getUint16(p + 10, true), size = tail.getUint32(p + 12, true), start = tail.getUint32(p + 16, true);
  if (start === 0xffffffff || count === 0xffff) throw new Error('This zip is too large to open here (over 4 GB).');
  const dir = await view(start, start + size), files = [];
  for (let i = 0, o = 0; i < count; i++) {
    if (dir.getUint32(o, true) !== 0x02014b50) throw new Error('This zip file is damaged.');
    const locked = dir.getUint16(o + 8, true) & 1, method = dir.getUint16(o + 10, true), packed = dir.getUint32(o + 20, true);
    const nameLen = dir.getUint16(o + 28, true), at = dir.getUint32(o + 42, true);
    const path = new TextDecoder().decode(new Uint8Array(dir.buffer, o + 46, nameLen));
    o += 46 + nameLen + dir.getUint16(o + 30, true) + dir.getUint16(o + 32, true);
    const name = path.split('/').pop();
    if (!name || name.startsWith('.') || path.startsWith('__MACOSX/')) continue; // folders and system clutter
    files.push({ path, name, async blob() {
      if (locked) throw new Error(`${name} is password-protected.`);
      if (packed === 0xffffffff) throw new Error(`${name} is too large to open here (over 4 GB).`);
      const head = await view(at, at + 30), from = at + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      const data = blob.slice(from, from + packed);
      if (method === 0) return data;
      if (method !== 8) throw new Error(`${name} uses a compression this site cannot open.`);
      return new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    } });
  }
  return files;
}

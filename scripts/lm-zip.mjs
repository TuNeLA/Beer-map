// PintsNow: the one file that we need out of a zip (no package: the converter runs on the owner's computer with plain Node).
// Reads the list at the end of the zip (also zip64), then unpacks one member as a stream into a file. Stored and deflate only.
import { open, mkdir, stat } from "node:fs/promises";
import { createReadStream, createWriteStream } from "node:fs";
import { createInflateRaw } from "node:zlib";
import { pipeline } from "node:stream/promises";
import { dirname } from "node:path";

export async function zipList(file) {
  const f = await open(file, "r");
  try {
    const size = (await f.stat()).size, n = Math.min(size, 65557 + 20), b = Buffer.alloc(n); await f.read(b, 0, n, size - n);
    let e = -1; for (let i = n - 22; i >= 0; i--) if (b.readUInt32LE(i) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error("not a complete zip: " + file);
    let cnt = b.readUInt16LE(e + 10), len = b.readUInt32LE(e + 12), at = b.readUInt32LE(e + 16);
    if ((cnt === 0xffff || len === 0xffffffff || at === 0xffffffff) && e >= 20 && b.readUInt32LE(e - 20) === 0x07064b50) {
      const h = Buffer.alloc(56); await f.read(h, 0, 56, Number(b.readBigUInt64LE(e - 20 + 8)));
      cnt = Number(h.readBigUInt64LE(32)); len = Number(h.readBigUInt64LE(40)); at = Number(h.readBigUInt64LE(48));
    }
    const d = Buffer.alloc(len); await f.read(d, 0, len, at); const out = [];
    for (let i = 0, o = 0; i < cnt && o + 46 <= len; i++) {
      if (d.readUInt32LE(o) !== 0x02014b50) break;
      const nl = d.readUInt16LE(o + 28), xl = d.readUInt16LE(o + 30), cl = d.readUInt16LE(o + 32), m = { name: d.toString("utf8", o + 46, o + 46 + nl), method: d.readUInt16LE(o + 10), csize: d.readUInt32LE(o + 20), size: d.readUInt32LE(o + 24), at: d.readUInt32LE(o + 42) };
      for (let x = o + 46 + nl, end = x + xl; x + 4 <= end;) {   // zip64 extra field
        const id = d.readUInt16LE(x), l = d.readUInt16LE(x + 2); let p = x + 4;
        if (id === 1) for (const k of ["size", "csize", "at"]) if (m[k] === 0xffffffff && p + 8 <= x + 4 + l) { m[k] = Number(d.readBigUInt64LE(p)); p += 8; }
        x += 4 + l;
      }
      out.push(m); o += 46 + nl + xl + cl;
    }
    return out;
  } finally { await f.close(); }
}
export async function unzipTo(file, member, to) {
  if (member.method !== 0 && member.method !== 8) throw new Error("zip method " + member.method + " in " + file);
  const f = await open(file, "r"), h = Buffer.alloc(30); await f.read(h, 0, 30, member.at); await f.close();
  if (h.readUInt32LE(0) !== 0x04034b50) throw new Error("bad zip member in " + file);
  const start = member.at + 30 + h.readUInt16LE(26) + h.readUInt16LE(28); await mkdir(dirname(to), { recursive: true });
  const src = createReadStream(file, { start, end: start + member.csize - 1, highWaterMark: 1 << 20 }), dst = createWriteStream(to);
  if (member.method === 8) await pipeline(src, createInflateRaw(), dst); else await pipeline(src, dst);
  const n = (await stat(to)).size; if (n !== member.size) throw new Error("zip member has " + n + " bytes, expected " + member.size + ": " + file);
  return to;
}

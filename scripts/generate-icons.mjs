// Minimal PNG generator — creates solid-color icons without external deps
import { writeFileSync } from 'fs';

function crc32(buf) {
  let c, table = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c;
  }
  c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeData = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeData));
  return Buffer.concat([len, typeData, crc]);
}

function createPNG(width, height, r, g, b) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const rawData = [];
  for (let y = 0; y < height; y++) {
    rawData.push(0); // filter: None
    for (let x = 0; x < width; x++) {
      rawData.push(r, g, b);
    }
  }
  const deflated = deflate(Buffer.from(rawData));

  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflated),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Minimal deflate (store blocks — no compression, but valid)
function deflate(data) {
  const out = [];
  // zlib header: CM=8, CINFO=7, FCHECK to make it mod 31 == 0
  const fdict = 0, flevel = 0;
  const cmf = 0x78;
  const flg = (fdict << 5) | (flevel << 6);
  const check = (cmf * 256 + flg) % 31;
  const zlibHeader = Buffer.alloc(2);
  zlibHeader[0] = cmf;
  zlibHeader[1] = flg + (check === 0 ? 0 : 31 - check);
  out.push(zlibHeader);

  const MAX_BLOCK = 65535;
  let pos = 0;
  while (pos < data.length) {
    const remaining = data.length - pos;
    const blockSize = Math.min(remaining, MAX_BLOCK);
    const isLast = (pos + blockSize >= data.length) ? 1 : 0;
    const btype = 0; // stored
    const len = blockSize;
    const nlen = (~len) & 0xFFFF;
    const header = Buffer.alloc(5);
    header.writeUInt8(isLast | (btype << 1), 0);
    header.writeUInt16LE(len, 1);
    header.writeUInt16LE(nlen, 3);
    out.push(header);
    out.push(data.slice(pos, pos + blockSize));
    pos += blockSize;
  }

  // adler32
  let s1 = 1, s2 = 0;
  for (let i = 0; i < data.length; i++) {
    s1 = (s1 + data[i]) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  const adler = Buffer.alloc(4);
  adler.writeUInt32BE(((s2 << 16) | s1) >>> 0);
  out.push(adler);

  return Buffer.concat(out);
}

const THEME = '#05A17F';
const r = parseInt(THEME.slice(1, 3), 16);
const g = parseInt(THEME.slice(3, 5), 16);
const b = parseInt(THEME.slice(5, 7), 16);

writeFileSync('public/icon-192.png', createPNG(192, 192, r, g, b));
writeFileSync('public/icon-512.png', createPNG(512, 512, r, g, b));
console.log('Created public/icon-192.png and public/icon-512.png');

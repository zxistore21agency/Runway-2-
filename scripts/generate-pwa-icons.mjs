import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Minimal pure-Node PNG encoder for solid crisp PWA icons with a geometric R2 mark
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) {
    c = (c >>> 8) ^ crcTable[(c ^ buf[i]) & 0xff];
  }
  return (c ^ -1) >>> 0;
}
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderIcon(size, maskable = false) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const pad = maskable ? Math.round(size * 0.18) : Math.round(size * 0.08);
  const r = size * (maskable ? 0 : 0.22);

  const bgR = 158, bgG = 27, bgB = 34; // #9E1B22 deep red
  const goldR = 176, goldG = 141, goldB = 87; // #B08D57 gold accent
  const white = [255, 255, 255];

  const innerMin = pad;
  const innerMax = size - pad;
  const cx = size / 2;
  const cy = size / 2;
  const span = innerMax - innerMin;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      let inside = true;
      if (!maskable && r > 0) {
        const dx = x < r ? r - x : x > size - 1 - r ? x - (size - 1 - r) : 0;
        const dy = y < r ? r - y : y > size - 1 - r ? y - (size - 1 - r) : 0;
        if (dx * dx + dy * dy > r * r) inside = false;
      }

      const idx = rowStart + 1 + x * 4;
      if (!inside) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      // Normalize inside safe box [0..1]
      const nx = (x - innerMin) / span;
      const ny = (y - innerMin) / span;

      // Subtle rounded frame or runway stripes motif
      let isWhite = false;
      let isGold = false;

      // Diagonal runway chevrons + crisp "R" architectural geometric mark
      const outerStroke = 0.11;
      const inBox = nx >= 0.18 && nx <= 0.82 && ny >= 0.18 && ny <= 0.82;
      if (inBox) {
        // Left vertical stem
        if (nx >= 0.22 && nx <= 0.22 + outerStroke && ny >= 0.22 && ny <= 0.78) isWhite = true;
        // Top bar
        if (ny >= 0.22 && ny <= 0.22 + outerStroke && nx >= 0.22 && nx <= 0.62) isWhite = true;
        // Mid bar
        if (ny >= 0.45 && ny <= 0.45 + outerStroke * 0.9 && nx >= 0.22 && nx <= 0.62) isWhite = true;
        // Right bowl of R
        if (nx >= 0.54 && nx <= 0.66 && ny >= 0.26 && ny <= 0.50) isWhite = true;
        // Diagonal leg of R
        const legX = 0.38 + (ny - 0.52) * 0.95;
        if (ny >= 0.52 && ny <= 0.78 && Math.abs(nx - legX) <= 0.065) isWhite = true;
        // Gold horizontal runway bar at bottom right (represents "2" runway lane)
        if (ny >= 0.68 && ny <= 0.78 && nx >= 0.66 && nx <= 0.82) isGold = true;
        if (ny >= 0.22 && ny <= 0.31 && nx >= 0.70 && nx <= 0.82) isGold = true;
        if (ny >= 0.45 && ny <= 0.54 && nx >= 0.70 && nx <= 0.82) isGold = true;
      }

      // Outer border ring subtle highlight
      const distEdge = Math.min(x, y, size - 1 - x, size - 1 - y);
      const subtleHighlight = maskable ? false : distEdge < size * 0.025 && Math.hypot(x - cx, y - cy) < size * 0.7;

      if (isWhite) {
        raw[idx] = white[0];
        raw[idx + 1] = white[1];
        raw[idx + 2] = white[2];
        raw[idx + 3] = 255;
      } else if (isGold) {
        raw[idx] = goldR;
        raw[idx + 1] = goldG;
        raw[idx + 2] = goldB;
        raw[idx + 3] = 255;
      } else {
        raw[idx] = subtleHighlight ? bgR + 18 : bgR;
        raw[idx + 1] = subtleHighlight ? bgG + 10 : bgG;
        raw[idx + 2] = subtleHighlight ? bgB + 10 : bgB;
        raw[idx + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const outDir = path.resolve('public');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'pwa-192x192.png'), renderIcon(192, false));
fs.writeFileSync(path.join(outDir, 'pwa-512x512.png'), renderIcon(512, false));
fs.writeFileSync(path.join(outDir, 'pwa-maskable-512x512.png'), renderIcon(512, true));
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), renderIcon(180, true));

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none">
  <rect width="100" height="100" rx="22" fill="#9E1B22"/>
  <path d="M24 26h26c8.8 0 16 6.7 16 15s-7.2 15-16 15H36v18H24V26zm12 11v8h13c2.8 0 5-1.8 5-4s-2.2-4-5-4H36z" fill="#FFFFFF"/>
  <path d="M46 54l16 20H48L35 56h11z" fill="#FFFFFF"/>
  <rect x="68" y="26" width="12" height="10" rx="2" fill="#B08D57"/>
  <rect x="68" y="46" width="12" height="10" rx="2" fill="#B08D57"/>
  <rect x="68" y="64" width="12" height="10" rx="2" fill="#B08D57"/>
</svg>`;
fs.writeFileSync(path.join(outDir, 'icon.svg'), svg);
console.log('PWA icons generated in public/');

// Gera apps/desktop/app-icon.png (1024x1024): quadrado arredondado roxo #A855F7 com uma espiral branca.
// Sem dependências: escreve o PNG na mão (zlib do Node). Os ícones por plataforma saem de `tauri icon app-icon.png`.
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const N = 1024;
const RADIUS = 230;
const PURPLE = [0xa8, 0x55, 0xf7];
const TURN = 62; // distância entre voltas da espiral (px)
const STROKE = 20;

const smooth = (edge0, edge1, x) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

function pixel(x, y) {
  // quadrado arredondado
  const qx = Math.abs(x - N / 2) - (N / 2 - RADIUS);
  const qy = Math.abs(y - N / 2) - (N / 2 - RADIUS);
  const dist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - RADIUS;
  const alpha = 1 - smooth(-1, 1, dist);
  if (alpha <= 0) return [0, 0, 0, 0];
  // espiral de Arquimedes r = TURN * theta / 2π: distância até a volta mais próxima
  const dx = x - N / 2;
  const dy = y - N / 2;
  const r = Math.hypot(dx, dy);
  const theta = Math.atan2(dy, dx);
  const k = (r - (TURN * theta) / (2 * Math.PI)) / TURN;
  const d = Math.abs(k - Math.round(k)) * TURN;
  const on = r < 380 && r > 24 ? 1 - smooth(STROKE / 2 - 1.5, STROKE / 2 + 1.5, d) : 0;
  const c = PURPLE.map((v) => Math.round(v + (255 - v) * on));
  return [...c, Math.round(alpha * 255)];
}

const raw = Buffer.alloc(N * (N * 4 + 1));
for (let y = 0; y < N; y++) {
  raw[y * (N * 4 + 1)] = 0;
  for (let x = 0; x < N; x++) raw.set(pixel(x + 0.5, y + 0.5), y * (N * 4 + 1) + 1 + x * 4);
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(N, 0);
ihdr.writeUInt32BE(N, 4);
ihdr[8] = 8; // 8 bits
ihdr[9] = 6; // RGBA
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
writeFileSync(fileURLToPath(new URL("../app-icon.png", import.meta.url)), png);
console.log(`app-icon.png gerado (${png.length} bytes)`);
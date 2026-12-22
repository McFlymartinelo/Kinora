import fs from 'node:fs';

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const invert = (s: string) => [...s].map((b) => (b === '1' ? '0' : '1')).join('');

function bars(ean: string): string {
  const [first, ...rest] = [...ean].map(Number) as [number, ...number[]];
  const left = rest.slice(0, 6).map((d, i) =>
    PARITY[first]![i] === 'L' ? L[d]! : [...invert(L[d]!)].reverse().join(''));
  return `101${left.join('')}01010${rest.slice(6).map((d) => invert(L[d]!)).join('')}101`;
}

/** Vidéo Y4M où le boîtier tremble un peu, sous un éclairage inégal et légèrement penché. */
export function writeBarcodeVideo(file: string, ean: string): void {
  const [width, height, scale] = [640, 480, 3];
  const code = bars(ean);
  const frames = [0, 2, -1, 3, 1].map((shift) => {
    const y = Buffer.alloc(width * height);
    for (let row = 0; row < height; row++)
      for (let col = 0; col < width; col++) {
        const x = col - 180 - shift + (row - 240) * 0.06;
        const inside = Math.abs(row - 240) < 70 && x > -30 && x < code.length * scale + 30;
        const dark = inside && x >= 0 && code[Math.floor(x / scale)] === '1';
        y[row * width + col] = !inside ? 70 : dark ? 40 : 150 + Math.round(col / 10);
      }
    return Buffer.concat([Buffer.from('FRAME\n'), y, Buffer.alloc((width * height) / 2, 128)]);
  });
  fs.writeFileSync(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`), ...frames]));
}

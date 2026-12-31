import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

/** iPhones take the 180 px one, everything else reads the manifest. */
export const ICONS = [
  { file: 'apple-icon.png', size: 180 },
  { file: 'icons/icon-192.png', size: 192 },
  { file: 'icons/icon-512.png', size: 512 },
];

/** Draws every icon from the one SVG, with no transparency: iOS paints that black. */
export async function makeIcons(source, outDir) {
  const svg = await readFile(source);
  for (const { file, size } of ICONS) {
    const target = path.join(outDir, file);
    await mkdir(path.dirname(target), { recursive: true });
    await sharp(svg, { density: 300 }).resize(size, size).flatten({ background: '#161211' }).png({ palette: true }).toFile(target);
  }
}

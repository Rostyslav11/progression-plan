import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { ICONS, makeIcons } from './icon.mjs';

it('draws every icon at its size, with no see-through parts', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'icons-'));
  await makeIcons('assets/icon.svg', dir);
  for (const { file, size } of ICONS) {
    const image = sharp(path.join(dir, file));
    expect(await image.metadata()).toMatchObject({ width: size, height: size, format: 'png' });
    expect((await image.stats()).isOpaque).toBe(true);
  }
});

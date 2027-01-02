// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { APP_NAME } from '@/shared/app';
import RootLayout, { metadata, viewport } from './layout';
import Page from './page';

vi.mock('next/font/local', () => ({ default: () => ({ variable: 'font' }) }));

it('sets the colours before anything is painted, and holds no personal data', () => {
  const html = renderToStaticMarkup(
    <RootLayout>
      <Page />
    </RootLayout>,
  );
  expect(html).toMatch(/^<html lang="en" data-theme="light" class="font"><head><\/head><body><script>\(function applyTheme/);
  expect(html).toContain('aria-busy="true"');
});

it('names the app for the Home Screen and stays out of search', () => {
  expect(metadata.appleWebApp).toMatchObject({ capable: true, title: APP_NAME });
  expect(metadata.robots).toEqual({ index: false, follow: false });
  // Zooming has to stay possible.
  expect(viewport).not.toHaveProperty('maximumScale');
});

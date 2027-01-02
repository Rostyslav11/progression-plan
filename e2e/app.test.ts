import type { Server } from 'node:http';
import { expect, request, test, type BrowserContext, type Page } from '@playwright/test';
import { sampleItems } from '../src/test/sample';
import { localDay } from '../src/shared/dates';
import { toFile } from '../src/shared/transfer';
import { startGoogle } from './google';

let google: Server;
test.beforeAll(async () => {
  google = await startGoogle();
});
test.afterAll(() => google.close());

/** Gives the browser a passkey device that says yes, as Face ID would. */
async function addFaceId(context: BrowserContext, page: Page) {
  const session = await context.newCDPSession(page);
  await session.send('WebAuthn.enable');
  await session.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

const weightBox = (page: Page) => page.getByRole('textbox', { name: 'Weight in kilograms' });
async function withGoogle(page: Page, email: string) {
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await page.getByRole('link', { name: email }).click();
}
/** Anything that sticks out lets the page slide sideways, and pushes the navigation off the screen. */
async function fitsThePhone(page: Page) {
  const { wide, high } = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, high: innerHeight }));
  expect(wide).toBe(0);
  const tabs = page.getByRole('navigation', { name: 'Main' });
  if (await tabs.isVisible()) {
    const box = (await tabs.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(high);
  }
}
const synced = (page: Page) => page.getByText('Everything is saved.');

test('sign in, log offline, open offline, sync, and start fresh after signing out', async ({ context, page }) => {
  await addFaceId(context, page);

  await test.step('the owner comes in with Google and sets up Face ID', async () => {
    await page.goto('/');
    await withGoogle(page, 'owner@example.com');
    await expect(page.getByRole('link', { name: 'Weigh in' })).toBeVisible();
    await page.evaluate(() => navigator.serviceWorker.ready);
    await fitsThePhone(page);
    await page.getByRole('link', { name: 'More' }).click();
    await expect(page.getByText('owner@example.com')).toBeVisible();
    await fitsThePhone(page);
    await page.getByRole('button', { name: 'Set up Face ID' }).click();
    await expect(page.getByRole('button', { name: 'Set up Face ID' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Today' }).click();
  });

  await test.step('a weight logged without a connection stays on the phone', async () => {
    await context.setOffline(true);
    await page.getByRole('link', { name: 'Weigh in' }).click();
    await weightBox(page).fill('71,2');
    await page.getByRole('button', { name: 'Save weight' }).click();
    await expect(page.getByText(/^Saved for/)).toBeVisible();
    await page.goto('/weight');
    await expect(weightBox(page)).toHaveValue('71.2');
    await page.getByRole('link', { name: 'More' }).click();
    await expect(page.getByText('1 entry only on this phone. No connection.')).toBeVisible();
  });

  await test.step('a whole workout goes in without a connection', async () => {
    const button = (name: string | RegExp) => page.getByRole('button', { name });
    // Two taps within 400 ms count as one, so a set is only saved once.
    // It counts as saved once the screen lists it, which is after the phone has written it.
    const saved = page.getByRole('list', { name: 'Saved sets' }).getByRole('listitem');
    const save = async (name: string) => {
      const before = await saved.count();
      await page.waitForTimeout(450);
      await button(name).click();
      await expect(saved).toHaveCount(before + 1);
    };
    const next = async (name: string) => {
      await page.waitForTimeout(450);
      await button(`Next: ${name}`).click();
      await expect(page.getByRole('heading', { name })).toBeVisible();
    };

    await page.getByRole('link', { name: 'Your data' }).click();
    await page.getByLabel('Choose a file').setInputFiles({
      name: 'training.json',
      mimeType: 'application/json',
      buffer: Buffer.from(toFile(sampleItems(await page.evaluate(() => new Date().toLocaleDateString('sv'))), localDay())),
    });
    await button('Load it').click();
    await page.getByRole('link', { name: 'See today' }).click();
    await page.getByRole('link', { name: /Planche hold/ }).click();
    await fitsThePhone(page);
    for (const set of [1, 2, 3]) await save(`Save set ${set}`);
    await next('Front lever raises');
    await save('Save set 1');
    await next('Bench press');
    await fitsThePhone(page);
    await button('One rep more').click();
    await save('Save set 1');
    // The app is closed in the middle, as when the phone runs out of battery.
    await page.goto('/');
    await page.getByRole('link', { name: /Bench press/ }).click();
    await save('Save set 2');
    await next('Leg press');
    await save('Save set 1');
    await page.waitForTimeout(450);
    await button('Finish workout').click();
    await expect(page.getByText('New record, was 40 kg × 8')).toBeVisible();
    await button('Done').click();
    await expect(page.getByRole('link', { name: /Bench press/ })).toContainText('6 and 6');
  });

  await test.step('an exercise added by mistake goes out again, and undo brings back a wrong tap', async () => {
    const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
    await page.getByRole('link', { name: 'Add an exercise' }).click();
    await page.getByRole('button', { name: /^Pull-ups/ }).click();
    await button('Add it').click();
    await expect(page.getByRole('heading', { name: 'Pull-ups' })).toBeVisible();
    await button('Remove from this workout').click();
    await expect(page.getByText('Pull-ups removed')).toBeVisible();
    await expect(page.getByRole('link', { name: /Pull-ups/ })).toHaveCount(0);
    await button('Edit').click();
    await button('Remove Bench press').click();
    await expect(page.getByText('With 2 sets')).toBeVisible();
    await button('Undo').click();
    await button('Done').click();
    await expect(page.getByRole('link', { name: /Bench press/ })).toContainText('6 and 6');
    await expect(page.getByRole('link', { name: /Pull-ups/ })).toHaveCount(0);
  });

  await test.step('a finger puts the exercises in another order', async () => {
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const order = () => page.locator('.sort-list li b').allTextContents();
    await button('Edit').click();
    expect(await order()).toEqual(['Planche hold', 'Front lever raises', 'Bench press', 'Leg press']);
    const from = (await button('Move Bench press').boundingBox())!;
    const to = (await button('Move Planche hold').boundingBox())!;
    const x = from.x + from.width / 2;
    await page.mouse.move(x, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, to.y + to.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect.poll(order).toEqual(['Bench press', 'Planche hold', 'Front lever raises', 'Leg press']);
    await button('Done').click();
    await page.reload();
    await expect(page.locator('.entries-list b').first()).toHaveText('Bench press');
  });

  await test.step('the plan can be changed for the weeks to come', async () => {
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await page.goto('/plan');
    await page.getByRole('link', { name: /^Sunday/ }).waitFor();
    await fitsThePhone(page);
    await page.getByRole('link', { name: /^Sunday/ }).click();
    await page.getByRole('link', { name: 'Add an exercise' }).click();
    await page.getByRole('button', { name: /^Pull-ups/ }).click();
    await button('Add it').click();
    await button('Sets: one more').click();
    await button('Back').click();
    await expect(page.getByRole('link', { name: /^Pull-ups/ })).toContainText('3 × 5–8');
    await page.reload();
    await expect(page.getByRole('link', { name: /^Pull-ups/ })).toContainText('3 × 5–8');
    await button('Remove Pull-ups').click();
    await button('Undo').click();
    await expect(page.getByRole('link', { name: /^Pull-ups/ })).toBeVisible();
    await button('Back').click();
    await page.getByRole('heading', { name: 'Your plan' }).waitFor();
    await button('Back').click();
    await expect(page.getByRole('heading', { name: 'More' })).toBeVisible();
  });

  await test.step('it reaches the server when the connection is back', async () => {
    await context.setOffline(false);
    await page.getByRole('button', { name: 'Sync now' }).click();
    await expect(synced(page)).toBeVisible();
  });

  await test.step('a report can be read by anyone with its link, until it is cancelled', async () => {
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await page.getByRole('link', { name: /^Report for Claude/ }).click();
    await button('Create link').click();
    await expect(page.getByText('12 weeks, 3 opens left')).toBeVisible();
    const address = await page.locator('.address').innerText();

    // Someone else: no cookies, no scripts.
    const claude = await request.newContext();
    expect((await claude.head(address)).status()).toBe(200);
    const report = await claude.get(address);
    expect(report.headers()['content-type']).toBe('text/plain; charset=utf-8');
    expect(await report.text()).toMatch(/^# Training report[^]*- Bench press: [^]*End of report\n$/);

    await page.reload();
    await expect(page.getByText('12 weeks, 2 opens left')).toBeVisible();
    await button('Cancel this link now').click();
    await expect(page.getByRole('heading', { name: 'This link is dead' })).toBeVisible();
    expect((await claude.get(address)).status()).toBe(404);
    await claude.dispose();
    await button('Back').click();
    await expect(page.getByRole('heading', { name: 'More' })).toBeVisible();
  });

  await test.step('somebody else gets a profile of their own, on the same phone', async () => {
    await page.getByRole('button', { name: 'Sign out' }).click();
    await withGoogle(page, 'sam@example.com');
    await expect(page.getByRole('link', { name: 'Weigh in' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Bench press/ })).toHaveCount(0);
    await page.getByRole('link', { name: 'Weigh in' }).click();
    await weightBox(page).fill('60,5');
    await page.getByRole('button', { name: 'Save weight' }).click();
    await page.getByRole('link', { name: 'More' }).click();
    await expect(page.getByText('sam@example.com')).toBeVisible();
    await page.getByRole('button', { name: 'Sync now' }).click();
    await expect(synced(page)).toBeVisible();
  });

  await test.step('a phone that holds training lets only the same person sign in again', async () => {
    await context.clearCookies();
    await page.getByRole('button', { name: 'Sync now' }).click();
    await withGoogle(page, 'owner@example.com');
    await expect(page.getByText('This phone holds the training of somebody else.')).toBeVisible();
    await withGoogle(page, 'sam@example.com');
    await expect(page.getByRole('link', { name: '60.5 kg' })).toBeVisible();
    await page.getByRole('link', { name: 'More' }).click();
    await expect(synced(page)).toBeVisible();
  });

  await test.step('signing out empties the phone, signing in brings it all back', async () => {
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('button', { name: 'Sign in with Face ID' }).click();
    await expect(page.getByRole('link', { name: '71.2 kg' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Bench press/ })).toContainText('6 and 6');
  });
});

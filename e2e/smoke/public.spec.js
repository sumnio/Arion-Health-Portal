import { test, expect } from '@playwright/test';
import { join } from 'node:path';

test('landing page keeps the clinic-focused actions, carousel, map, and responsive layout', async ({ page }) => {
  const viewportSizes = [
    [2560, 1025], [1920, 1080], [1440, 900], [1440, 738], [1280, 720], [1024, 738],
    [820, 1180], [768, 750], [425, 750], [390, 844], [375, 750], [320, 750], [320, 400],
    [750, 375],
  ];
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  for (const [width, height] of viewportSizes) {
    const viewport = { width, height };
    await page.setViewportSize(viewport);
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'Welcome to Arion Health Portal' })).toBeVisible();
    await expect(page.locator('.portal-header .brand > span')).toBeVisible();
    await expect(page.getByRole('link', { name: /^Login/ }).first()).toHaveAttribute('href', '/login');
    const compact = width <= 720;
    const mobileClearance = width <= 767;
    await expect(page.getByRole('link', { name: 'Login', exact: true })).toHaveCount(width > 760 ? 2 : 1);
    await expect(page.getByRole('link', { name: 'Register' }).first()).toHaveAttribute('href', '/register');
    await expect(page.getByRole('heading', { name: 'Arion Medical Surgical Clinic' })).toBeVisible();
    await expect(page.locator('address')).toContainText('1700 Metro Manila');
    const phone = page.locator('.clinic-contact-phone');
    await expect(phone).toHaveAttribute('href', 'tel:+63288210577');
    const directions = page.getByRole('link', { name: /^Get Directions/ });
    await expect(directions).toHaveAttribute('href', /google\.com\/maps/);
    const launcher = page.getByRole('button', { name: 'Open Arion Assistant' });
    await expect(launcher).toBeVisible();
    await expect(page.locator('.arion-assistant')).toHaveCSS('position', 'fixed');
    const initialLauncherBox = await launcher.boundingBox();
    // The approved desktop launcher clearance is 24px horizontally and 20px
    // vertically; compact layouts retain the 12px safe-area clearance.
    expect(width - initialLauncherBox.x - initialLauncherBox.width).toBe(mobileClearance ? 12 : 24);
    expect(height - initialLauncherBox.y - initialLauncherBox.height).toBe(mobileClearance ? 12 : 20);
    if (compact) expect(initialLauncherBox.width).toBe(56);
    await expect(page.getByRole('button', { name: 'Show clinic photo 1' })).toBeVisible();
    const areas = await page.evaluate(() => {
      const bounds = selector => {
        const { top, right, bottom, left, height } = document.querySelector(selector).getBoundingClientRect();
        return { top, right, bottom, left, height };
      };
      return {
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        scrollHeight: document.documentElement.scrollHeight,
        hero: bounds('.hero-copy'), photo: bounds('.hero-art'), card: bounds('.clinic-contact-strip'),
        slides: bounds('.clinic-photo-slides'),
        book: bounds('.hero-actions .primary'), caption: bounds('figcaption'), dots: bounds('.clinic-carousel-controls'),
      };
    });
    expect(areas.overflow, `${width}px document overflow`).toBe(0);
    expect(areas.photo.left).toBeGreaterThanOrEqual(0);
    expect(areas.photo.right).toBeLessThanOrEqual(width);
    expect(areas.photo.right - areas.slides.right).toBeLessThanOrEqual(1.5);
    expect(areas.caption.right).toBeLessThanOrEqual(areas.dots.left + 1);
    expect(areas.book.height).toBe(42);
    expect(areas.card.top - Math.max(areas.hero.bottom, areas.photo.bottom)).toBeLessThanOrEqual(37);
    if (width <= 900) expect(areas.photo.top).toBeGreaterThan(areas.hero.bottom);
    else {
      expect(areas.photo.left).toBeGreaterThan(areas.hero.right);
      expect(areas.scrollHeight, `${width}×${height} desktop page height`).toBeLessThanOrEqual(height + 1);
    }

    const screenshotDir = process.env.ARION_LANDING_SCREENSHOTS;
    const screenshotName = `landing-${width}x${height}`;
    if (screenshotDir) {
      await page.locator('.clinic-photo-slide.is-active').evaluate(img => img.decode());
      await page.screenshot({ path: join(screenshotDir, `${screenshotName}-viewport.png`) });
      await page.screenshot({ path: join(screenshotDir, `${screenshotName}-full.png`), fullPage: true });
    }
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const contactBox = await directions.boundingBox();
    const launcherBox = await launcher.boundingBox();
    expect(launcherBox).toEqual(initialLauncherBox);
    expect(contactBox.y + contactBox.height).toBeLessThan(launcherBox.y);
    await directions.click({ trial: true });
    await phone.click({ trial: true });
    await launcher.click();
    const panel = page.getByRole('dialog', { name: 'Arion Assistant' });
    const box = await panel.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    await expect(panel.getByRole('textbox', { name: 'Message Arion Assistant' })).toBeVisible();
    if (screenshotDir && ((width === 320 && height === 400) || (width === 750 && height === 375))) {
      await page.screenshot({ path: join(screenshotDir, `${screenshotName}-assistant.png`) });
    }
  }
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Show clinic photo 2' }).click();
  await expect(page.locator('figcaption')).toHaveText('Inside Arion Medical Surgical Clinic');
  await expect(page.getByRole('img', { name: /Reception area/ })).toBeVisible();
  await page.clock.runFor(5000);
  await expect(page.locator('figcaption')).toHaveText('Arion Medical Surgical Clinic');
  await page.getByRole('link', { name: 'Book an Appointment' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByRole('link', { name: /Back to Home/ }).click();
  await page.getByRole('navigation', { name: 'Public navigation' }).getByRole('link', { name: 'Login' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByRole('link', { name: /Back to Home/ }).click();
  await page.getByRole('link', { name: 'Register', exact: true }).click();
  await expect(page).toHaveURL(/\/register/);
});

test('public login page loads without fatal browser errors', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/login');

  await expect(page.getByRole('heading', { name: 'Login to Your Account' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('unknown routes show only a concise not-found action', async ({ page }) => {
  await page.goto('/doctor/dashbdwdoard');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back Home', exact: true })).toBeVisible();
  await expect(page.getByText(/milestone|placeholder|ready for the next/i)).toHaveCount(0);
});

test('Patient registration phone input ignores invalid characters and extra digits without invalidating a valid number', async ({ page }) => {
  await page.goto('/register');
  const phone = page.getByLabel('Phone Number');
  await phone.fill('0917abc4567');
  await expect(phone).toHaveValue('');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await phone.fill('0917 123 4567');
  await expect(phone).toHaveValue('09171234567');
  await phone.press('8');
  await expect(phone).toHaveValue('09171234567');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText('Enter an 11-digit Philippine mobile number starting with 09.')).toHaveCount(0);
});

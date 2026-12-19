export default async function run(page, ui) {
  const result = { checks: [], errors: [] };
  page.on('pageerror', (error) => result.errors.push(error.message));
  const root = page.locator('html');
  await page.waitForSelector('#themeTopButton');
  const initial = await root.getAttribute('data-theme');
  const initialBody = await page.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor);
  result.checks.push({ theme: 'initial', value: initial, body: initialBody });

  await page.locator('#themeTopButton').click();
  await page.waitForSelector('[data-theme-choice="light"]');
  await page.locator('[data-theme-choice="light"]').click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  const light = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    bg: getComputedStyle(document.body).backgroundColor,
    text: getComputedStyle(document.body).color,
    sidebar: getComputedStyle(document.querySelector('.sidebar')).backgroundColor,
  }));
  result.checks.push({ theme: 'light', ...light });
  await page.screenshot({ path: '/tmp/theme-light.png' });

  await page.locator('[data-theme-choice="raspberry-pi"]').click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'raspberry-pi');
  const pi = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
    bg: getComputedStyle(document.body).backgroundColor,
  }));
  result.checks.push({ theme: 'raspberry-pi', ...pi });
  await page.screenshot({ path: '/tmp/theme-pi.png' });
  await page.locator('[data-close]').last().click();
  await page.reload();
  await page.waitForSelector('#themeTopButton');
  result.checks.push({ theme: 'persisted', value: await root.getAttribute('data-theme') });

  await page.locator('#themeTopButton').click();
  await page.locator('[data-theme-choice="dark"]').click();
  await page.locator('[data-close]').last().click();
  await page.reload();
  await page.waitForSelector('#themeTopButton');
  result.checks.push({ theme: 'reset-dark', value: await root.getAttribute('data-theme') });
  return result;
}

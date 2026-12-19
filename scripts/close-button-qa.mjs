export default async function run(page, ui) {
  await page.waitForSelector('#closeAppButton');
  const details = await page.locator('#closeAppButton').evaluate((button) => {
    const rect = button.getBoundingClientRect();
    const style = getComputedStyle(button);
    return {
      ariaLabel: button.getAttribute('aria-label'),
      text: button.innerText,
      visible: rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden',
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      viewport: { width: innerWidth, height: innerHeight },
    };
  });
  return details;
}

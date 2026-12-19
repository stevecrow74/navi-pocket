export default async function run(page, ui) {
  const pageErrors = [];
  let openedUrl = null;
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.route('**/navi-api/open-external', async (route) => {
    openedUrl = route.request().postDataJSON().url;
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true }) });
  });
  await page.waitForSelector('#tabsButton');
  await page.evaluate(async () => {
    state.currentSong = { kind: 'song', id: 'qa-song', title: 'Test Track', artist: 'Test Artist' };
    await openTabsSearch();
  });
  await page.screenshot({ path: '/tmp/navi-pocket-songsterr-open.png' });
  return {
    frameRemoved: await page.locator('#songsterrFrame, #songsterrIframe').count() === 0,
    openedUrl,
    pageErrors,
  };
}

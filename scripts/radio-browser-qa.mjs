export default async function run(page, ui) {
  const result = { checks: [], errors: [] };
  page.on('pageerror', (error) => result.errors.push(error.message));
  const check = (name, value) => result.checks.push({ name, ...value });

  await page.waitForSelector('[data-nav="radio"]');
  await page.locator('[data-nav="radio"]').click();
  await page.waitForSelector('.radio-card');
  check('radio-list', { stations: await page.locator('.radio-card').count(), scrollWidth: await page.evaluate(() => document.documentElement.scrollWidth) });

  await page.locator('.radio-card').first().locator('[data-radio-play]').click();
  await page.waitForFunction(() => state.currentSong?.kind === 'radio');
  await page.locator('#playerTitle').click();
  await page.waitForSelector('#nowPanel.active');
  check('radio-now', { live: await page.locator('#nowPanel .live-badge').count(), controls: await page.locator('#nowPanel .np-controls button').count(), lyrics: await page.locator('#nowPanel .np-section').count() });

  await page.evaluate(() => {
    state.currentTime = 0;
    state.lyrics = {
      synced: true,
      source: 'QA',
      lines: Array.from({ length: 60 }, (_, index) => ({ time: index * 3, text: `Lyric line ${index + 1}` })),
    };
    state.lyricsLoading = false;
    renderNowPanel();
  });
  await page.waitForSelector('#nowPanel .np-lyrics-scroll');
  await page.evaluate(() => {
    state.currentTime = 90;
    updateLyricHighlight();
  });
  await page.waitForTimeout(300);
  check('radio-now-lyrics-layout', await page.evaluate(() => {
    const details = document.querySelector('.now-playing-details');
    const lyrics = document.querySelector('.np-lyrics-section');
    const scroll = document.querySelector('.np-lyrics-scroll');
    return {
      panesSideBySide: details.getBoundingClientRect().right <= lyrics.getBoundingClientRect().left,
      lyricsAutoScrolled: scroll.scrollTop > 0,
      detailsStayedPut: details.scrollTop === 0,
    };
  }));
  await page.screenshot({ path: '/tmp/radio-final-now.png' });

  await page.setViewportSize({ width: 390, height: 844 });
  check('radio-mobile-drawer', await page.evaluate(() => {
    const details = document.querySelector('.now-playing-details').getBoundingClientRect();
    const lyrics = document.querySelector('.np-lyrics-section').getBoundingClientRect();
    return {
      width: document.documentElement.scrollWidth,
      inner: 390,
      panesStacked: details.bottom <= lyrics.top,
    };
  }));
  await page.screenshot({ path: '/tmp/radio-final-mobile.png' });
  return result;
}

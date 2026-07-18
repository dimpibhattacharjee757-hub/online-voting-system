const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('console', msg => console.log('BROWSER', msg.type(), msg.text()));
  try {
    const response = await page.goto('http://127.0.0.1:8000', { waitUntil: 'load' });
    console.log('PAGE STATUS', response.status());
    await page.waitForTimeout(10000);
    const statusText = await page.evaluate(() => document.getElementById('statusBox').textContent);
    console.log('STATUS TEXT', statusText);
  } catch (err) {
    console.error('ERROR', err);
  } finally {
    await browser.close();
  }
})();

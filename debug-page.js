const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];

  page.on('pageerror', err => errors.push({ type: 'pageerror', text: err.message }));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push({ type: 'console', text: msg.text() });
  });

  try {
    const response = await page.goto('http://127.0.0.1:8000', { waitUntil: 'networkidle' });
    console.log('status', response && response.status());
    await page.waitForTimeout(12000);
    const statusText = await page.evaluate(() => document.getElementById('statusBox').textContent);
    console.log('statusText', statusText);
    console.log('errors', JSON.stringify(errors, null, 2));
  } catch (err) {
    console.error('ERR', err.message);
  } finally {
    await browser.close();
  }
})();

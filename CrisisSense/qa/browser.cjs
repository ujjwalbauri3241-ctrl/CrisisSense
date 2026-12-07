// Run from the project directory with the optional QA dependencies installed.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { once } = require('node:events');

async function run() {
  delete process.env.GEMINI_API_KEY; // QA must stay offline even in a configured shell.
  const { handler } = await import('../server.js');
  const server = createServer(handler).listen(0, '127.0.0.1');
  await once(server, 'listening');
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
    const errors = [];
    for (const width of [1366, 360]) {
      const page = await browser.newPage({
        viewport: { width, height: 860 },
        reducedMotion: 'reduce',
      });
      page.setDefaultTimeout(3500);
      page.on('pageerror', (e) => {
        errors.push(e.message);
        console.error(e.message);
      });
      await page.addInitScript({ path: require.resolve('axe-core/axe.min.js') });
      await page.goto('http://127.0.0.1:' + server.address().port);
      const action = (name) =>
        page
          .locator('[data-action="' + name + '"]')
          .first()
          .click();
      const close = () => page.keyboard.press('Escape');
      async function audit(label) {
        const issues = await page.evaluate(async () => {
          const result = await window.axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          });
          return result.violations.map((v) => [
            v.id,
            v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary]),
          ]);
        });
        if (issues.length) {
          console.log(width, label, JSON.stringify(issues));
          errors.push(label);
        }
        const overflow = await page.evaluate(() =>
          [document.documentElement, document.querySelector('dialog[open]')]
            .filter(Boolean)
            .some((el) => el.scrollWidth > el.clientWidth + 1),
        );
        if (overflow) errors.push(label + ' overflow at ' + width);
      }
      await page.waitForSelector('#cases button');
      assert.equal(await page.locator('#cases button').count(), 8);
      await audit('Overview');
      await action('expand');
      assert.equal(await page.locator('.ops').evaluate((el) => el.inert), true);
      await close();
      await action('new');
      assert.equal(await page.evaluate(() => document.activeElement.tagName), 'TEXTAREA');
      await audit('Intake');
      await action('sample');
      await page.locator('#intake .primary').click();
      await page.locator('[data-filter=Review]').click();
      assert.equal(await page.locator('#cases .caseRow').count(), 4);
      const entry = page.locator('#cases [data-case="1049"]');
      await entry.click();
      await audit('Review');
      await page.locator('[name=team]').selectOption({ label: 'Rescue 02' });
      await page.locator('[value=edit]').click();
      assert.match(await page.locator('#edit .error').innerText(), /Confirm/);
      await page.locator('[value=confirm]').click();
      assert.equal(await entry.count(), 0);
      await page.locator('[data-filter=All]').click();
      assert.equal(await page.locator('#markers [data-case="1049"]').count(), 1);
      await action('plan');
      await audit('Planner');
      await close();
      await action('trust');
      await audit('Trust');
      await close();
      await action('compare');
      await audit('Compare');
      await action('link');
      assert.equal(await page.locator('#cases .caseRow').count(), 11);
      await page.locator('#nav a[href="#teams"]').click();
      await page.waitForSelector('.teamGrid');
      await audit('Teams');
      await page.locator('#nav a[href="#log"]').click();
      await page.waitForSelector('.log');
      await audit('Activity log');
      await page.close();
      console.log('Completed browser flow at ' + width + 'px');
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

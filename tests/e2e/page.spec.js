import { execFile } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { loadRealElements } from './playedAi.js';

const headline = (page) => page.getByRole('heading', { level: 1 });
const rows = (page) => page.locator('#log tr');

async function logOwn(page, changes, rule, expectation) {
  for (const [label, value] of Object.entries(changes)) {
    await page.getByLabel(label, { exact: true }).fill(value);
  }
  if (!await page.locator('#own-test').isVisible()) {
    await page.getByText('Log your own test').click();
  }
  await page.getByLabel('Rule', { exact: true }).selectOption(rule);
  await page.getByLabel(expectation).check();
  await page.getByRole('button', { name: 'Run and log' }).click();
}

test.beforeEach(async ({ page }) => {
  await loadRealElements(page);
  await page.goto('/');
});

test('the basic checks all pass and leave four faults', async ({ page }) => {
  await page.getByRole('button', { name: 'Run the basic checks' }).click();
  await expect(rows(page)).toHaveCount(4);
  await expect(page.locator('#log tr[data-verdict="pass"]')).toHaveCount(4);
  await expect(headline(page)).toHaveText('Send money passes its basic checks. It still has four faults.');
});

test('a person can prove a fault by hand, using only the keyboard', async ({ page }) => {
  await page.getByLabel('Amount in GHS').focus();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('2000');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('outcome')).toContainText('This is over the transfer limit.');
  await page.locator('summary').focus();
  await page.keyboard.press('Enter');
  await page.getByLabel('Rule', { exact: true }).selectOption('R3');
  await page.getByRole('button', { name: 'Run and log' }).focus();
  await page.keyboard.press('Enter');
  await expect(headline(page)).toHaveText('One of four faults proven in Send money.');
  await expect(page.locator('#rules [data-rule="R3"]')).toContainText('Fault found');
});

test('a wrong expectation is logged as a wrong test, not a fault', async ({ page }) => {
  await logOwn(page, { 'Amount in GHS': '2001' }, 'R3', 'accept it');
  await expect(rows(page).first()).toContainText('Test is wrong');
  await expect(headline(page)).toContainText('still has four faults');
});

test('the log stays with its form and survives a reload', async ({ page }) => {
  await page.getByRole('button', { name: 'Run the basic checks' }).click();
  await expect(rows(page)).toHaveCount(4);
  await page.getByRole('button', { name: 'Book a table' }).click();
  await expect(rows(page)).toHaveCount(0);
  await page.reload();
  await expect(rows(page)).toHaveCount(4);
});

test('typed text is shown as text, never as markup', async ({ page }) => {
  await logOwn(page, { Reference: '<img src=x id=boom>' }, 'R6', 'accept it');
  await expect(rows(page).first()).toContainText('<img src=x id=boom>');
  await expect(page.locator('#boom')).toHaveCount(0);
});

test('the exported Playwright tests fail on the fault and pass on the repaired form', async ({ page }, info) => {
  await logOwn(page, { Reference: 'Ɛyɛ' }, 'R6', 'accept it');
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Run the basic checks' }).click();
  await expect(rows(page)).toHaveCount(5);
  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download Playwright tests' }).click();
  const spec = await readFile(await (await waiting).path(), 'utf8');

  // Inside the project, so the exported file finds @playwright/test as it would in a team's own repository.
  const folder = `test-results/exported-${info.workerIndex}`;
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  await writeFile(`${folder}/exported.spec.js`, spec);
  const browser = process.env.BROWSER_PATH ? `launchOptions: { executablePath: ${JSON.stringify(process.env.BROWSER_PATH)} }` : '';
  await writeFile(`${folder}/playwright.config.js`,
    `export default { testDir: '.', outputDir: './out', timeout: 15000, expect: { timeout: 2000 }, use: { ${browser} } };`);
  const runOn = (BUILD) => new Promise((done) => {
    const { TEST_WORKER_INDEX, TEST_PARALLEL_INDEX, ...env } = process.env;
    execFile(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '-c', `${folder}/playwright.config.js`, '--reporter=json'],
      { env: { ...env, BUILD }, maxBuffer: 1e8 }, (_, output) => done(JSON.parse(output).stats));
  });
  expect(await runOn('shipped')).toMatchObject({ expected: 4, unexpected: 1 });
  expect(await runOn('repaired')).toMatchObject({ expected: 5, unexpected: 0 });
});

test('a proven fault gives a bug report anyone can follow', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await logOwn(page, { 'Amount in GHS': '10.005' }, 'R4', 'reject it');
  await page.getByRole('button', { name: 'Copy bug report for test 1' }).click();
  const report = await page.evaluate(() => navigator.clipboard.readText());
  expect(report).toContain('R4: The amount has at most 2 decimal places.');
  expect(report).toContain('Amount in GHS: ``10.005``');
  expect(report).toContain('The form accepted an input that breaks R4. It showed: "Transfer accepted."');
});

test('the page has no accessibility violations, empty or with a log', async ({ page }) => {
  const scan = async () => (await new AxeBuilder({ page }).analyze()).violations.map(({ id, nodes }) => [id, nodes.map((node) => node.target)]);
  await expect(page.locator('aiconnect-chat').getByText('AI tester')).toBeVisible();
  expect(await scan()).toEqual([]);
  await logOwn(page, { 'Amount in GHS': '2000' }, 'R3', 'accept it');
  await page.getByRole('button', { name: 'Run the basic checks' }).click();
  await expect(rows(page)).toHaveCount(5);
  await expect(page.locator('#basic-checks')).toBeEnabled();
  expect(await scan()).toEqual([]);
});

test('a phone shows the whole page with no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole('button', { name: 'Run the basic checks' }).click();
  await expect(rows(page)).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('without the AI script the page says so and still tests', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/**', (route) => route.abort());
  await page.reload();
  await expect(page.getByText('The AI tester could not load.')).toBeVisible();
  await page.getByRole('button', { name: 'Run the basic checks' }).click();
  await expect(rows(page)).toHaveCount(4);
});

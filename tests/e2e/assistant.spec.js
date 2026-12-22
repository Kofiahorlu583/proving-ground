// The AI tester end to end: the real AI Connect script, the real tools and the real form, with a played model.
import { expect, test } from '@playwright/test';
import { playAi } from './playedAi.js';

const ask = async (page, question) => {
  await page.getByRole('textbox', { name: 'What should I test?' }).fill(question);
  await page.keyboard.press('Enter');
};
const read = { id: 'c1', name: 'read_form', arguments: {} };
const tests = (id, ...list) => ({ id, name: 'run_tests', arguments: { form: 'send-money', tests: list } });
const limit = { rule: 'R3', name: 'Exactly the limit', values: { amount: '2000' }, expect: 'accept' };
const report = { id: 'c3', name: 'file_report', arguments: { form: 'send-money', test: 1, severity: 'high',
  title: 'Transfers of exactly GHS 2,000.00 are rejected', impact: 'A customer cannot send the full amount allowed.' } };
const resultOf = (request) => request.messages.filter(({ role }) => role === 'tool').map(({ content }) => JSON.stringify(content)).at(-1);

test('the AI tests the live form, and the page decides what it proved', async ({ page }) => {
  const wrong = { rule: 'R3', name: 'Over the limit', values: { amount: '2001' }, expect: 'accept' };
  const requests = await playAi(page, [read, tests('c2', limit, wrong), 'Test 1 proves a fault in R3.']);
  await page.goto('/');
  await ask(page, 'Find a fault in this form');

  await expect(page.getByText('Test 1 proves a fault in R3.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('One of four faults proven in Send money.');
  await expect(page.locator('#log tr').nth(1)).toContainText('Fault');
  await expect(page.locator('#log tr').nth(0)).toContainText('Test is wrong');
  expect(resultOf(requests[1])).toContain('The amount has at most 2 decimal places.');
  expect(resultOf(requests[2])).toContain('fault');
  expect(resultOf(requests[2])).toContain('mistaken');
});

test('a bug report waits for the visitor, and declining files nothing', async ({ page }) => {
  await playAi(page, [tests('c2', limit), 'Proven.', report, 'Not filed.', { ...report, id: 'c4' }, 'Filed.']);
  await page.goto('/');
  await ask(page, 'Test the limit');
  await expect(page.getByText('Proven.')).toBeVisible();

  await ask(page, 'Report it');
  await page.getByRole('button', { name: 'Decline' }).click();
  await expect(page.getByText('Not filed.')).toBeVisible();
  await expect(page.locator('#log')).not.toContainText('high severity');

  await ask(page, 'Report it after all');
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(page.locator('#log')).toContainText('high severity. A customer cannot send the full amount allowed.');
});

test('rerunning the log on the repaired form shows the fault gone', async ({ page }) => {
  await playAi(page, [tests('c2', limit), 'Proven.']);
  await page.goto('/');
  await ask(page, 'Test the limit');
  await expect(page.getByText('Proven.')).toBeVisible();
  await page.getByRole('button', { name: 'Rerun on the repaired form' }).click();
  await expect(page.locator('#log tr')).toContainText('Works');
  await expect(page.locator('#build')).toHaveText('Version under test');
});

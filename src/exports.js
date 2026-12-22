// Turns the test log into work a team can use: a bug report in Markdown, and a Playwright spec that runs the same
// tests against the page. Tests that proved nothing are left out of the spec.

const quote = (value) => JSON.stringify(value).replace(/[\u2028\u2029]/g, (mark) => `\\u${mark.charCodeAt(0).toString(16)}`);
const code = (value) => (value === '' ? '(empty)' : `\`\`${value.includes('`') ? ` ${value} ` : value}\`\``);

export function bugReport(form, test) {
  const rule = form.rules.find((each) => each.id === test.faultRule);
  const title = test.report?.title ?? `${form.name}: ${test.name}`;
  const lines = [
    `# ${title}`, '',
    ...(test.report ? [`**Severity:** ${test.report.severity}`, '', test.report.impact, ''] : []),
    '## Requirement', '', `${rule.id}: ${rule.text}`, '',
    '## Steps to reproduce', '',
    `1. Open the ${form.name} form.`,
    ...form.fields.map((field, index) => `${index + 2}. ${field.label}: ${code(test.values[field.name])}`),
    `${form.fields.length + 2}. Press ${form.submit}.`, '',
    '## Expected', '', `The form ${test.expect}s this input.`, '',
    '## Actual', '', `${test.why} It showed: "${test.message}"`, '',
  ];
  return lines.join('\n');
}

export function playwrightSpec(form, log, address) {
  const tests = log.filter((test) => test.verdict === 'pass' || test.verdict === 'fault');
  const steps = (test) => form.fields.map((field) => (field.options
    ? `  await page.getByLabel(${quote(field.label)}, { exact: true }).selectOption(${quote(test.values[field.name])});`
    : `  await page.getByLabel(${quote(field.label)}, { exact: true }).fill(${quote(test.values[field.name])});`));
  return [
    `// ${form.name}: ${tests.length} tests exported from Proving Ground.`,
    '// Each test expects what the requirements say, so a test of an open fault fails until the form is repaired.',
    '// Set BUILD=repaired to run them against the repaired form.', '',
    "import { expect, test } from '@playwright/test';", '',
    `const ADDRESS = process.env.ADDRESS ?? ${quote(address)};`,
    "const BUILD = process.env.BUILD ?? 'shipped';", '',
    'test.beforeEach(async ({ page }) => {',
    `  await page.goto(\`\${ADDRESS}?form=${form.id}&build=\${BUILD}\`);`,
    '});',
    ...tests.flatMap((test) => ['',
      `test(${quote(`${test.number}. ${test.faultRule ?? test.rule}: ${test.name}`)}, async ({ page }) => {`,
      ...steps(test),
      `  await page.getByRole('button', { name: ${quote(form.submit)}, exact: true }).click();`,
      `  await expect(page.getByTestId('outcome')).toContainText(${quote(test.expect === 'accept' ? form.accepted : form.rejected)});`,
      '});']), '',
  ].join('\n');
}

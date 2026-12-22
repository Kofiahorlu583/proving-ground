// What the model can and cannot do through the tools.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FORMS } from '../../src/forms.js';
import { benchTools } from '../../src/tools.js';

function bench(log = []) {
  const calls = [];
  return { form: FORMS[0], log, calls,
    run: async (tests) => { calls.push(tests); return tests; },
    fileReport: (...report) => calls.push(report) };
}
const good = { rule: 'R3', name: 'The limit', values: { amount: '2000' }, expect: 'accept' };

test('read_form gives the rules and never says where the faults are', async () => {
  const text = await benchTools(bench()).callTool('read_form', {});
  assert.equal(JSON.parse(text).rules.length, 6);
  assert.doesNotMatch(text, /fault|shipped|repaired/i);
});

test('a test starts from the baseline and changes only the fields it names', async () => {
  const page = bench();
  await benchTools(page).callTool('run_tests', { form: 'send-money', tests: [good] });
  assert.deepEqual(page.calls[0][0].values, { ...FORMS[0].baseline, amount: '2000' });
});

for (const [what, args, message] of [
  ['another form', { form: 'book-table', tests: [good] }, /open form is send-money/],
  ['no tests', { form: 'send-money', tests: [] }, /1 to 8/],
  ['too many tests', { form: 'send-money', tests: Array(9).fill(good) }, /1 to 8/],
  ['an unknown rule', { form: 'send-money', tests: [{ ...good, rule: 'R9' }] }, /rule must be/],
  ['an unknown field', { form: 'send-money', tests: [{ ...good, values: { pin: '1' } }] }, /no field pin/],
  ['a value the list does not offer', { form: 'send-money', tests: [{ ...good, values: { account: 'Mine' } }] }, /one of Main/],
  ['a value that is not text', { form: 'send-money', tests: [{ ...good, values: { amount: { a: 1 } } }] }, /must be a text/],
  ['a very long value', { form: 'send-money', tests: [{ ...good, values: { reference: 'a'.repeat(301) } }] }, /at most 300/],
  ['one bad test in a batch', { form: 'send-money', tests: [good, { ...good, expect: 'maybe' }] }, /expect must be/],
]) {
  test(`run_tests refuses ${what} and runs nothing`, async () => {
    const page = bench();
    await assert.rejects(benchTools(page).callTool('run_tests', args), message);
    assert.equal(page.calls.length, 0);
  });
}

test('file_report refuses a test that proved no fault', async () => {
  const page = bench([{ number: 1, verdict: 'pass' }, { number: 2, verdict: 'fault' }]);
  const report = { form: 'send-money', title: 'T', severity: 'high', impact: 'I' };
  const tools = benchTools(page);
  await assert.rejects(tools.callTool('file_report', { ...report, test: 1 }), /proved a fault/);
  await assert.rejects(tools.callTool('file_report', { ...report, test: 7 }), /proved a fault/);
  await assert.rejects(tools.callTool('file_report', { ...report, test: 2, severity: 'huge' }), /severity/);
  assert.equal(page.calls.length, 0);
  assert.equal(await tools.callTool('file_report', { ...report, test: 2 }), '{"filed":2}');
});

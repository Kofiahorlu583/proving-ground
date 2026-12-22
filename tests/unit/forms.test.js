// The claims the page makes about its forms: the basic checks find nothing, every fault can be proven, each test
// proves the fault of its own rule, and the repaired form passes everything.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FORMS, errorsOf } from '../../src/forms.js';
import { faultsFound, judge } from '../../src/judge.js';
import { readTest } from '../../src/tools.js';

const PROOFS = {
  'send-money': {
    R3: [{ amount: '2000' }, 'accept'], R4: [{ amount: '10.005' }, 'reject'],
    R5: [{ account: 'Savings', amount: '298' }, 'reject'], R6: [{ reference: 'Ɛyɛ' }, 'accept'],
  },
  'create-account': {
    R2: [{ username: 'Kofi_A' }, 'reject'], R3: [{ email: 'esi+work@example.com' }, 'accept'],
    R4: [{ age: '18' }, 'accept'], R6: [{ confirm: 'Harmattan7' }, 'reject'],
  },
  'book-table': {
    R1: [{ guest: '   ' }, 'reject'], R2: [{ party: '0' }, 'reject'],
    R4: [{ time: '21:30' }, 'accept'], R5: [{ party: '8' }, 'reject'],
  },
};

function runOn(form, raw, build) {
  const read = readTest(form, raw);
  const errors = errorsOf(form, read.values, build);
  return { ...read, ...judge(form, read, { accepted: errors.length === 0, rules: errors.map(({ rule }) => rule) }) };
}

for (const form of FORMS) {
  test(`${form.name}: the baseline is accepted by both builds`, () => {
    assert.deepEqual(errorsOf(form, form.baseline, 'shipped'), []);
    assert.deepEqual(errorsOf(form, form.baseline, 'repaired'), []);
  });

  test(`${form.name}: the basic checks all pass and find no fault`, () => {
    const log = form.basicChecks.map((check) => runOn(form, check, 'shipped'));
    assert.deepEqual(log.map(({ verdict }) => verdict), form.basicChecks.map(() => 'pass'));
  });

  test(`${form.name}: every planted fault can be proven, and no longer shows once repaired`, () => {
    const proofs = Object.entries(PROOFS[form.id]).map(([rule, [values, expect]]) => ({ rule, name: rule, values, expect }));
    assert.deepEqual(proofs.map(({ rule }) => rule), Object.keys(form.faults));
    for (const proof of proofs) {
      const shipped = runOn(form, proof, 'shipped');
      assert.equal(shipped.verdict, 'fault', `${proof.rule}: ${shipped.why}`);
      assert.equal(shipped.faultRule, proof.rule);
      assert.equal(runOn(form, proof, 'repaired').verdict, 'pass');
    }
    assert.equal(faultsFound(proofs.map((proof) => runOn(form, proof, 'shipped'))).size, Object.keys(form.faults).length);
  });
}

test('the 1% fee is rounded to the nearest pesewa at the edge of the balance', () => {
  const [form] = FORMS;
  const accepts = (amount) => errorsOf(form, { ...form.baseline, account: 'Savings', amount }, 'repaired').length === 0;
  assert.equal(accepts('297.03'), true);
  assert.equal(accepts('297.04'), false);
});

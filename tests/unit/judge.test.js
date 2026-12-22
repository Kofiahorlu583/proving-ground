// A test proves something only when its expectation is right and it points at one rule.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FORMS, errorsOf } from '../../src/forms.js';
import { judge, ruleStatus } from '../../src/judge.js';

const [form] = FORMS;
function verdict(rule, changes, expect) {
  const values = { ...form.baseline, ...changes };
  const errors = errorsOf(form, values, 'shipped');
  return judge(form, { rule, values, expect }, { accepted: errors.length === 0, rules: errors.map((each) => each.rule) });
}

test('a wrong expectation is never a fault', () => {
  assert.equal(verdict('R3', { amount: '2001' }, 'accept').verdict, 'mistaken');
  assert.equal(verdict('R3', { amount: '1999' }, 'reject').verdict, 'mistaken');
});

test('an input that breaks two rules proves nothing', () => {
  assert.equal(verdict('R1', { phone: '1', amount: '0' }, 'reject').verdict, 'unclear');
});

test('an input that breaks another rule proves nothing about this one', () => {
  assert.equal(verdict('R3', { phone: '1' }, 'reject').verdict, 'unclear');
});

test('a rejection for the wrong reason does not count as a pass', () => {
  // R4 is broken and unchecked, and the form rejects the reference instead.
  const result = verdict('R4', { amount: '10.005', reference: 'Ɛyɛ' }, 'reject');
  assert.equal(result.verdict, 'unclear');
  assert.match(result.why, /for R6, not for R4/);
});

test('two false rejections at once are not pinned on either rule', () => {
  assert.equal(verdict('R3', { amount: '2000', reference: 'Ɛyɛ' }, 'accept').verdict, 'unclear');
});

test('a false rejection is pinned on the rule the form names, whatever rule was under test', () => {
  assert.equal(verdict('R2', { amount: '2000' }, 'accept').faultRule, 'R3');
});

test('a rule with passing tests is not called correct', () => {
  assert.equal(ruleStatus([], 'R1').text, 'Not tested');
  assert.equal(ruleStatus([{ verdict: 'pass', rule: 'R1' }], 'R1').text, '1 test, no fault yet');
  assert.equal(ruleStatus([{ verdict: 'unclear', rule: 'R1' }], 'R1').text, 'Not tested');
});

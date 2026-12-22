// Decides what a test proves. The requirements settle what should happen and the form on the page settles what did
// happen, so neither a person nor a model can claim a fault the form does not show.
//
//   fault     the form broke a rule, and this test shows which one
//   pass      the form did what the rules say
//   mistaken  the test expected something the rules do not say
//   unclear   the result would not show which rule is responsible

import { brokenRules } from './forms.js';

const list = (ids) => (ids.length < 2 ? ids.join('') : `${ids.slice(0, -1).join(', ')} and ${ids.at(-1)}`);

export function judge(form, { rule, values, expect }, outcome) {
  const broken = brokenRules(form, values);
  if (expect === 'accept' && broken.length > 0) {
    return { verdict: 'mistaken', why: `This input breaks ${list(broken)}, so the form should reject it.` };
  }
  if (expect === 'reject' && broken.length === 0) {
    return { verdict: 'mistaken', why: 'Every rule allows this input, so the form should accept it.' };
  }
  if (expect === 'reject' && broken.length > 1) {
    return { verdict: 'unclear', why: `This input breaks ${list(broken)}. Break one rule at a time.` };
  }
  if (expect === 'reject' && broken[0] !== rule) {
    return { verdict: 'unclear', why: `This input breaks ${broken[0]}, not ${rule}.` };
  }
  if (expect === 'reject' && !outcome.accepted && !outcome.rules.includes(rule)) {
    return { verdict: 'unclear', why: `The form rejected this for ${list(outcome.rules)}, not for ${rule}.` };
  }
  if (outcome.accepted === (expect === 'accept')) {
    return { verdict: 'pass', why: `The form ${outcome.accepted ? 'accepted' : 'rejected'} this, as it should.` };
  }
  if (outcome.accepted) {
    return { verdict: 'fault', faultRule: rule, why: `The form accepted an input that breaks ${rule}.` };
  }
  if (outcome.rules.length > 1) {
    return { verdict: 'unclear', why: `The form rejected this for ${list(outcome.rules)}. Change one field at a time.` };
  }
  return { verdict: 'fault', faultRule: outcome.rules[0],
    why: `The form rejected an input that ${outcome.rules[0]} allows.` };
}

export const faultsFound = (log) => new Set(log.filter((test) => test.verdict === 'fault').map((test) => test.faultRule));

// What the log says about one rule. A rule with no fault found is not proven right, and the wording says so.
export function ruleStatus(log, id) {
  if (faultsFound(log).has(id)) {
    return { state: 'fault', text: 'Fault found' };
  }
  const passes = log.filter((test) => test.verdict === 'pass' && test.rule === id).length;
  return passes === 0
    ? { state: 'untested', text: 'Not tested' }
    : { state: 'pass', text: `${passes} ${passes === 1 ? 'test' : 'tests'}, no fault yet` };
}

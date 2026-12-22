// The page: the open form, its rules, the test log and the headline that follows them. A test types into the form a
// visitor sees and submits it, then reads the result from the page.

import { addAssistant } from './assistant.js';
import { bugReport, playwrightSpec } from './exports.js';
import { FORMS, brokenRules, errorsOf, formById } from './forms.js';
import { faultsFound, judge, ruleStatus } from './judge.js';
import { readTest } from './tools.js';

const $ = (id) => document.getElementById(id);
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
const VERDICTS = { fault: 'Fault', pass: 'As expected', mistaken: 'Test is wrong', unclear: 'Proves nothing' };

function h(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name.startsWith('on')) {
      node.addEventListener(name.slice(2), value);
    } else if (value !== false && value !== undefined) {
      node.setAttribute(name, value === true ? '' : value);
    }
  }
  node.append(...children.filter((child) => child !== null));
  return node;
}

// The log of each form is kept in this browser. Storage can be off or hold an older shape, and the page works without.
const storageKey = (form) => `proving-ground:1:${form.id}`;
function savedLog(form) {
  try {
    const log = JSON.parse(localStorage.getItem(storageKey(form)));
    const known = (test) => form.rules.some((rule) => rule.id === test.rule) && Object.hasOwn(VERDICTS, test.verdict)
      && form.fields.every((field) => typeof test.values[field.name] === 'string');
    return Array.isArray(log) && log.every(known) ? log : [];
  } catch {
    return [];
  }
}
function saveLog() {
  try {
    localStorage.setItem(storageKey(state.form), JSON.stringify(state.log));
  } catch {
    // The log then lasts as long as the page.
  }
}

const query = new URLSearchParams(location.search);
const firstForm = formById(query.get('form')) ?? FORMS[0];
const state = {
  form: firstForm,
  log: savedLog(firstForm),
  build: query.get('build') === 'repaired' ? 'repaired' : 'shipped',
  running: false,
};

// ---- The form under test

const readValues = () => Object.fromEntries(state.form.fields.map(({ name }) => [name, $(`field-${name}`).value]));

function fill(values) {
  for (const { name } of state.form.fields) {
    const input = $(`field-${name}`);
    input.classList.toggle('changed', values[name] !== state.form.baseline[name]);
    input.value = values[name];
  }
}

function clearOutcome() {
  $('outcome').replaceChildren();
  delete $('outcome').dataset.accepted;
}

function submitForm(event) {
  event.preventDefault();
  const errors = errorsOf(state.form, readValues(), state.build);
  const accepted = errors.length === 0;
  $('outcome').dataset.accepted = accepted;
  $('outcome').replaceChildren(
    h('strong', {}, accepted ? state.form.accepted : state.form.rejected),
    ...errors.map(({ rule, error }) => h('span', { 'data-rule': rule }, error)),
  );
}

// What the page shows, read back from the page.
function readOutcome() {
  const outcome = $('outcome');
  return {
    accepted: outcome.dataset.accepted === 'true',
    rules: [...outcome.querySelectorAll('[data-rule]')].map((error) => error.dataset.rule),
    message: [...outcome.children].map((line) => line.textContent).join(' '),
  };
}

function drawForm() {
  const { form } = state;
  $('form-name').textContent = form.name;
  $('build').textContent = state.build === 'repaired' ? 'Repaired version' : 'Version under test';
  $('fields').replaceChildren(...form.fields.map(({ name, label, hint, options }) => {
    const shared = { id: `field-${name}`, name, 'aria-describedby': hint ? `hint-${name}` : undefined };
    return h('div', { class: 'field' },
      h('label', { for: `field-${name}` }, label),
      options
        ? h('select', shared, ...options.map((option) => h('option', {}, option)))
        : h('input', { ...shared, type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }),
      hint ? h('p', { class: 'hint', id: `hint-${name}` }, hint) : null);
  }));
  $('submit').textContent = form.submit;
  $('own-rule').replaceChildren(...form.rules.map(({ id, text }) => h('option', { value: id }, `${id}: ${text}`)));
  fill(form.baseline);
  clearOutcome();
}

// ---- Running tests

const still = matchMedia('(prefers-reduced-motion: reduce)');
const pause = (ms) => new Promise((done) => { setTimeout(done, still.matches ? 0 : ms); });

function submitValues(values) {
  fill(values);
  clearOutcome();
  $('form').requestSubmit();
  return readOutcome();
}

// One batch runs at a time, since every batch types into the same form.
let queue = Promise.resolve();
function inTurn(work) {
  const result = queue.then(async () => {
    state.running = true;
    draw();
    try {
      return await work();
    } finally {
      state.running = false;
      markRule(null);
      draw();
    }
  });
  queue = result.catch(() => {});
  return result;
}

function markRule(id) {
  for (const row of $('rules').children) {
    row.classList.toggle('testing', row.dataset.rule === id);
  }
}

const run = (tests, { by, signal }) => {
  const { form } = state;
  return inTurn(async () => {
    const results = [];
    for (const test of tests) {
      if (signal?.aborted || state.form !== form) {
        break;
      }
      markRule(test.rule);
      fill(test.values);
      await pause(260);
      const outcome = submitValues(test.values);
      const result = { number: (state.log.at(-1)?.number ?? 0) + 1, ...test, by, message: outcome.message,
        ...judge(form, test, outcome) };
      state.log.push(result);
      results.push(result);
      saveLog();
      draw();
      markRule(test.rule);
      await pause(420);
    }
    return results;
  });
};

// Every test of the log again, on the form with its faults repaired.
const retest = () => inTurn(async () => {
  const { build } = state;
  state.build = 'repaired';
  $('build').textContent = 'Repaired version';
  for (const test of state.log) {
    const { accepted } = submitValues(test.values);
    test.repaired = accepted === (brokenRules(state.form, test.values).length === 0);
    draw();
    await pause(120);
  }
  state.build = build;
  drawForm();
  saveLog();
});

function fileReport(number, report) {
  state.log.find((test) => test.number === number).report = report;
  saveLog();
  draw();
}

// ---- Drawing what the tests show

function headline() {
  const { form, log } = state;
  const total = Object.keys(form.faults).length;
  const found = faultsFound(log).size;
  if (found === 0) {
    return `${form.name} passes its basic checks. It still has ${WORDS[total]} faults.`;
  }
  if (found < total) {
    return `${WORDS[found][0].toUpperCase()}${WORDS[found].slice(1)} of ${WORDS[total]} faults proven in ${form.name}.`;
  }
  return `All ${WORDS[total]} faults proven in ${form.name}.`;
}

function drawRules() {
  $('rules').replaceChildren(...state.form.rules.map(({ id, text }) => {
    const status = ruleStatus(state.log, id);
    return h('li', { 'data-rule': id, 'data-state': status.state },
      h('span', { class: 'rule-id' }, id),
      h('div', {}, h('p', {}, text), h('p', { class: 'status' }, status.text)));
  }));
}

function changedInputs(test) {
  const changed = state.form.fields.filter(({ name }) => test.values[name] !== state.form.baseline[name]);
  if (changed.length === 0) {
    return [h('span', { class: 'inputs' }, 'The ordinary input')];
  }
  return changed.map(({ name, label }) => h('span', { class: 'inputs' }, `${label}: `,
    test.values[name] === '' ? 'left empty' : h('code', {}, test.values[name])));
}

function drawLog() {
  $('log').replaceChildren(...[...state.log].reverse().map((test) => h('tr', { 'data-verdict': test.verdict },
    h('td', { class: 'number' }, String(test.number)),
    h('td', {}, test.rule),
    h('td', {}, h('span', { class: 'test-name' }, test.report?.title ?? test.name), ...changedInputs(test),
      test.report ? h('span', { class: 'impact' }, `${test.report.severity} severity. ${test.report.impact}`) : null),
    h('td', {}, test.by),
    h('td', {}, test.expect === 'accept' ? 'Accept' : 'Reject'),
    h('td', {}, h('strong', { class: 'verdict' }, VERDICTS[test.verdict]), h('span', { class: 'why' }, test.why)),
    h('td', {}, test.repaired === undefined ? 'Not run' : (test.repaired ? 'Works' : 'Still wrong')),
    h('td', {}, test.verdict === 'fault'
      ? h('button', { type: 'button', class: 'quiet', 'aria-label': `Copy bug report for test ${test.number}`,
        onclick: (event) => copy(event.currentTarget, bugReport(state.form, test)) }, 'Copy bug report')
      : ''))));
  const empty = state.log.length === 0;
  $('log-table').hidden = empty;
  $('log-empty').hidden = !empty;
  $('log-actions').hidden = empty;
}

function draw() {
  const title = headline();
  // The headline is a live region, so it is only written when it changes.
  if ($('headline').textContent !== title) {
    $('headline').textContent = title;
  }
  drawRules();
  drawLog();
  for (const button of document.querySelectorAll('[data-waits]')) {
    button.disabled = state.running;
  }
}

function openForm(form) {
  state.form = form;
  state.log = savedLog(form);
  for (const tab of document.querySelectorAll('[data-form]')) {
    tab.setAttribute('aria-pressed', String(tab.dataset.form === form.id));
  }
  drawForm();
  draw();
}

// ---- What the visitor presses

async function copy(button, text) {
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Copy failed';
  }
  setTimeout(() => { button.textContent = label; }, 1600);
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$('forms').append(...FORMS.map((form) => h('button', { type: 'button', 'data-form': form.id, 'data-waits': true,
  onclick: () => openForm(form) }, form.name)));
$('form').addEventListener('submit', submitForm);
$('fields').addEventListener('input', clearOutcome);
$('basic-checks').addEventListener('click', () => run(
  state.form.basicChecks.map((check) => readTest(state.form, check)), { by: 'Page' }));
$('own-test').addEventListener('submit', (event) => {
  event.preventDefault();
  const answers = new FormData(event.currentTarget);
  run([{ rule: answers.get('rule'), name: 'Your test', values: readValues(), expect: answers.get('expect') }], { by: 'You' });
});
$('retest').addEventListener('click', retest);
$('export').addEventListener('click', () => download(`${state.form.id}.spec.js`,
  playwrightSpec(state.form, state.log, `${location.origin}${location.pathname}`)));
$('clear').addEventListener('click', () => {
  if (confirm(`Clear all ${state.log.length} tests from the log?`)) {
    state.log = [];
    saveLog();
    draw();
  }
});

openForm(firstForm);
addAssistant($('assistant'), {
  get form() { return state.form; },
  get log() { return state.log; },
  run,
  fileReport,
});

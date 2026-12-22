// The tools the visitor's AI gets, through the `tools` property of <aiconnect-chat>. They run in the page: a test
// fills in the real form, submits it and reads what the form showed. The model's arguments are checked here, since
// a model can send anything.

const SEVERITIES = ['low', 'medium', 'high', 'critical'];
const MAX_TESTS = 8;
const MAX_TEXT = 300;

function text(value, name, max = MAX_TEXT) {
  if (typeof value !== 'string' || value.trim() === '' || value.length > max) {
    throw new Error(`${name} must be a text of 1 to ${max} characters.`);
  }
  return value.trim();
}

// One test as the page runs it: a known rule, an expectation, and the baseline with the named fields changed.
export function readTest(form, raw) {
  const test = raw ?? {};
  const rule = form.rules.find((each) => each.id === test.rule);
  if (!rule) {
    throw new Error(`rule must be one of ${form.rules.map((each) => each.id).join(', ')}.`);
  }
  if (test.expect !== 'accept' && test.expect !== 'reject') {
    throw new Error('expect must be "accept" or "reject".');
  }
  const changes = test.values ?? {};
  if (typeof changes !== 'object' || Array.isArray(changes)) {
    throw new Error('values must be an object of field names and texts.');
  }
  const values = { ...form.baseline };
  for (const [name, given] of Object.entries(changes)) {
    const field = form.fields.find((each) => each.name === name);
    if (!field) {
      throw new Error(`There is no field ${name}. The fields are ${form.fields.map((each) => each.name).join(', ')}.`);
    }
    if (typeof given !== 'string' && typeof given !== 'number') {
      throw new Error(`The value of ${name} must be a text.`);
    }
    const value = String(given);
    if (value.length > MAX_TEXT || /[\r\n]/.test(value)) {
      throw new Error(`The value of ${name} must be one line of at most ${MAX_TEXT} characters.`);
    }
    if (field.options && !field.options.includes(value)) {
      throw new Error(`${name} must be one of ${field.options.join(', ')}.`);
    }
    values[name] = value;
  }
  return { rule: rule.id, name: text(test.name, 'name', 120), values, expect: test.expect };
}

export const TOOL_LABELS = {
  read_form: 'Reading the form and its rules',
  run_tests: 'Testing the form',
  file_report: 'Filing a bug report',
};

const DEFINITIONS = [
  {
    name: 'read_form',
    description: 'Reads the form open on the page: its fields, its rules, the valid baseline input and every test run so '
      + 'far. Call it first, and again when the visitor opens another form.',
    annotations: { readOnlyHint: true },
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'run_tests',
    description: 'Fills in the real form on the page and submits it, once for each test, then returns what the form did '
      + 'and what each test proves. Each test starts from the valid baseline, so give only the fields it changes.',
    inputSchema: {
      type: 'object',
      properties: {
        form: { type: 'string', description: 'The id of the form, from read_form.' },
        tests: {
          type: 'array', minItems: 1, maxItems: MAX_TESTS,
          items: {
            type: 'object',
            properties: {
              rule: { type: 'string', description: 'The one rule under test, such as R3.' },
              name: { type: 'string', maxLength: 120, description: 'A short plain name, such as "Exactly the limit".' },
              values: { type: 'object', additionalProperties: { type: 'string' },
                description: 'The fields to change from the baseline, by name.' },
              expect: { type: 'string', enum: ['accept', 'reject'], description: 'What the rules say should happen.' },
            },
            required: ['rule', 'name', 'values', 'expect'],
          },
        },
      },
      required: ['form', 'tests'],
    },
  },
  {
    name: 'file_report',
    description: 'Files a bug report for a test whose verdict is fault. The page adds the steps, so give only the title, '
      + 'the severity and the effect on a real user. The visitor approves each report.',
    inputSchema: {
      type: 'object',
      properties: {
        form: { type: 'string', description: 'The id of the form, from read_form.' },
        test: { type: 'integer', description: 'The number of the test that proved the fault.' },
        title: { type: 'string', maxLength: 120 },
        severity: { type: 'string', enum: SEVERITIES },
        impact: { type: 'string', maxLength: MAX_TEXT, description: 'What this does to a real user, in 1 or 2 sentences.' },
      },
      required: ['form', 'test', 'title', 'severity', 'impact'],
    },
  },
];

const summary = ({ number, rule, name, values, expect, verdict, why, message }) => (
  { number, rule, name, values, expect, formShowed: message, verdict, why });

// `bench` is the page's own side: the open form, its log, `run` and `fileReport`.
export function benchTools(bench) {
  const openForm = (id) => {
    if (id !== bench.form.id) {
      throw new Error(`The open form is ${bench.form.id}. Call read_form before testing it.`);
    }
    return bench.form;
  };
  const handlers = {
    read_form: () => {
      const { form, log } = bench;
      return {
        form: form.id, name: form.name,
        fields: form.fields.map(({ name, label, options, hint }) => ({ name, label, options, hint })),
        baseline: form.baseline,
        rules: form.rules.map(({ id, text: rule }) => ({ id, rule })),
        testsSoFar: log.slice(-40).map(summary),
      };
    },
    run_tests: async (args, signal) => {
      const form = openForm(args.form);
      if (!Array.isArray(args.tests) || args.tests.length < 1 || args.tests.length > MAX_TESTS) {
        throw new Error(`tests must hold 1 to ${MAX_TESTS} tests.`);
      }
      // Every test is read before the first one runs, so a mistake in the last leaves no half-run batch.
      const tests = args.tests.map((raw) => readTest(form, raw));
      return { results: (await bench.run(tests, { by: 'AI', signal })).map(summary) };
    },
    file_report: (args) => {
      openForm(args.form);
      const test = bench.log.find((each) => each.number === args.test);
      if (test?.verdict !== 'fault') {
        throw new Error('A report needs a test that proved a fault. Run one first.');
      }
      if (!SEVERITIES.includes(args.severity)) {
        throw new Error(`severity must be one of ${SEVERITIES.join(', ')}.`);
      }
      bench.fileReport(test.number, {
        title: text(args.title, 'title', 120), severity: args.severity, impact: text(args.impact, 'impact'),
      });
      return { filed: test.number };
    },
  };
  return {
    listTools: async () => DEFINITIONS,
    callTool: async (name, args = {}, { signal } = {}) => {
      if (!Object.hasOwn(handlers, name)) {
        throw new Error(`There is no tool ${name}.`);
      }
      return JSON.stringify(await handlers[name](args, signal));
    },
  };
}

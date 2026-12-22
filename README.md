# Proving Ground

An AI tester that has to prove its bugs, built on [AI Connect](https://github.com/tensorpass/aiconnect).

Ask an AI to test a form and it will give you a confident list of bugs, some of them invented. Here, the AI types into
a real form on the page, and the page decides whether each test proves anything. The AI cannot log a fault the form
did not show.

![The Send money form with three of its four faults proven](docs/screenshot.png)

*The screenshot uses the played AI from the browser tests. The form, the verdicts and the log are real.*

## Try it

There are three practice forms: a mobile money transfer, a sign-up and a table booking. Each has six written rules and
four faults. All of them pass their basic checks.

1. Press **Run the basic checks**. Everything passes, and all four faults are still there.
2. Ask the AI tester to find a fault, or open **Log your own test** and try it by hand.
3. Press **Rerun on the repaired form** to see the same tests pass once the faults are fixed.
4. Press **Download Playwright tests** to take the log away as a spec that runs.

## How a test is judged

| Verdict | Meaning |
| --- | --- |
| Fault | The form broke a rule, and this test shows which one |
| As expected | The form did what the rules say |
| Test is wrong | The test expected something the rules do not say |
| Proves nothing | The input breaks several rules, or the form rejected it for another reason |

The last two matter most with an AI. A model that expects the wrong result, or changes three fields at once, gets told
so and has to write a better test. A rule with only passing tests reads "no fault yet", never "correct".

## How it uses AI Connect

- **`tools` property.** The page gives `<aiconnect-chat>` three tools that run in the browser, so there is no server.
  `read_form` gives the rules, `run_tests` fills in and submits the visible form, and `file_report` writes up a fault.
- **Tool approval.** Tests run at once, since they only touch a practice form. A bug report asks the visitor first.
- **Arguments are checked in the page.** A batch with one bad test runs nothing. A report is refused unless its test
  proved a fault.
- **The answer is not in the tools.** `read_form` never tells the model that faults are planted, or where.

| File | What it does |
| --- | --- |
| `src/forms.js` | The forms, their rules and the planted faults |
| `src/judge.js` | What a test proves |
| `src/tools.js` | The AI's tools and their checks |
| `src/assistant.js` | The AI Connect chat, its instructions and approval rules |
| `src/exports.js` | Bug reports and Playwright specs |
| `src/main.js` | The page |

## Run it

You need Node.js 22 or later. The site has no build step.

```bash
npm ci
npm start        # http://localhost:4173
```

The AI tester needs an AI account connected through [AI Wallet](https://tensorpass.app/wallet) or one of the sign-ins in
the chat. To give visitors AI Connect's free answers, create a site key and paste it into `src/config.js`:

```bash
npx @tensorpass/aiconnect site-key your-name.github.io
```

## Tests

```bash
npx playwright install chromium
npm test
```

- **Unit tests** check that every planted fault can be proven, that the basic checks miss all of them, and that the
  repaired forms pass.
- **Browser tests** run the real AI Connect script against a played model, so they need no account. They also cover
  keyboard use, phone width, accessibility (axe) and the page without its AI script.
- **The export is tested by running it.** One test downloads a Playwright spec, runs it on the faulty form, where the
  fault must fail, then on the repaired form, where everything must pass.

The tests do not measure how well a given AI model finds faults.

## Limits

- The planted faults are in `src/forms.js`, so anyone who reads the source can find them.
- It tests the three practice forms, not a form of your own.

## Credits

Built by Sedoame Kofi Ahorlu with help from Claude, an AI assistant, on the code, tests and text. The played model in
`tests/e2e/playedAi.js` follows the approach of AI Connect's own browser tests (Apache-2.0). The typeface is Archivo
(SIL Open Font License, in `fonts/OFL.txt`).

MIT licence.

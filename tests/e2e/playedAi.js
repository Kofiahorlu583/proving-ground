// A played AI for the browser tests, so they need no account and give the same result each time. The page loads the
// real AI Connect script, from node_modules in place of the CDN. Only TensorPass's gateway is played: it streams the
// answers of `script`, in the way the SDK's own browser tests play it (apps/demo/e2e/playedGateway.ts, Apache-2.0).

import { fileURLToPath } from 'node:url';

const ELEMENTS = fileURLToPath(new URL('../../node_modules/@tensorpass/aiconnect-elements/dist/aiconnect-elements.js', import.meta.url));
const CORS = {
  'access-control-allow-origin': 'http://localhost:4173',
  'access-control-allow-headers': 'authorization, content-type, http-referer, x-title, x-tensorpass-dev-id',
  'access-control-allow-methods': 'GET, POST',
};
const PLANS = [{ id: 'pro', name: 'Pro', levels: ['quick', 'smart'], price: { amount: 2000, currency: 'usd' } }];

const event = (delta, reason) => `data: ${JSON.stringify({ choices: [{ delta, finish_reason: reason }] })}\n\n`;
function stream(answer) {
  if (typeof answer === 'string') {
    return `${event({ content: answer }, 'stop')}data: [DONE]\n\n`;
  }
  const calls = [answer].flat().map((call, index) => ({ index, id: call.id, type: 'function',
    function: { name: call.name, arguments: JSON.stringify(call.arguments) } }));
  return `${event({ tool_calls: calls }, 'tool_calls')}data: [DONE]\n\n`;
}

export async function loadRealElements(page) {
  await page.route('https://cdn.jsdelivr.net/**', (route) => route.fulfill({
    path: ELEMENTS, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
}

// `script` holds one answer for each request, in order. The requests come back, so a test can read what the model read.
export async function playAi(page, script) {
  const requests = [];
  await loadRealElements(page);
  await page.route('**/src/config.js', (route) => route.fulfill({
    contentType: 'text/javascript', body: "export const SITE_KEY = 'tpk_e2eSiteKeyOfTheDemo0000';" }));
  await page.route('https://plan.tensorpass.app/**', (route) => {
    const { pathname } = new URL(route.request().url());
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (pathname === '/v1/chat/completions') {
      requests.push(route.request().postDataJSON());
      return route.fulfill({ headers: { ...CORS, 'content-type': 'text/event-stream' },
        body: stream(script[requests.length - 1] ?? 'No answer left.') });
    }
    return route.fulfill({ headers: CORS,
      json: pathname === '/_plan/web/subscription' ? { status: 'active', plans: PLANS } : {} });
  });
  await page.addInitScript(() => localStorage.setItem('aiconnect:web-account', JSON.stringify({
    account: 'tensorpass', accessToken: 'tpp-1', refreshToken: 'tpr-1', expiresAt: Date.now() + 600_000 })));
  return requests;
}

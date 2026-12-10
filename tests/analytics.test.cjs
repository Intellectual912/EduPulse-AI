const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function harness() {
  const elements = new Map();
  const responses = [];
  function element(id) {
    if (!elements.has(id)) elements.set(id, {
      hidden: false, checked: false, value: '', textContent: '', innerHTML: '',
      rows: [{ cells: [{}] }], querySelectorAll: () => []
    });
    return elements.get(id);
  }
  const ctx = vm.createContext({
    document: { getElementById: element, addEventListener() {} },
    window: { location: { origin: 'http://local' } }, AbortController, URLSearchParams,
    fetch: (url, opts) => new Promise(resolve => responses.push({ url, opts, resolve }))
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'app.js'), 'utf8'), ctx);
  return { ctx, element, responses };
}

const reply = data => ({ ok: true, json: async () => data });

test('overview compares unmodified VLE days and distinguishes missing from zero', () => {
  const { ctx, element } = harness();
  ctx.renderComparativeGrid({ vle_active_days: { safe: 0, risk: 54 } },
    { vle_active_days: { safe: 2, risk: 1 } });
  const html = element('comparative-metrics-grid').innerHTML;
  assert.match(html, /0 days/);
  assert.match(html, /54 days/);
  assert.match(html, /value="54" max="54"/);
  assert.match(html, /n = 2/);
  assert.match(html, /Unavailable/);
});

test('a delayed cohort response cannot replace a newer result', async () => {
  const { ctx, element, responses } = harness();
  const old = ctx.loadStudents();
  const current = ctx.loadStudents();
  responses[1].resolve(reply({ students: [], total: 0, page: 1, limit: 25, total_pages: 1 }));
  await current;
  responses[0].resolve(reply({ students: [], total: 105, page: 2, limit: 25, total_pages: 5 }));
  await old;
  assert.ok(responses[0].opts.signal.aborted);
  assert.equal(element('pagination-info-text').textContent, 'No enrolments match these filters.');
  assert.equal(element('btn-next-page').disabled, true);
});

test('recorded zero differs from due work with an unrecorded score', () => {
  const { ctx } = harness();
  assert.equal(ctx.assessmentScoreLabel({ mean_score: 0 }), '0 / 100');
  assert.equal(ctx.assessmentScoreLabel({ n_assessments_due: 0 }), 'None due');
  assert.equal(ctx.assessmentScoreLabel({ n_assessments_due: 1, n_assessments_submitted: 0 }), 'No qualifying submission');
  assert.equal(ctx.assessmentScoreLabel({ n_assessments_due: 1, n_assessments_submitted: 1 }), 'No recorded score');
});

test('a delayed simulator reply cannot overwrite a newer input error', async () => {
  const { ctx, element, responses } = harness();
  const old = ctx.runSimulation();
  const current = ctx.runSimulation();
  responses[1].resolve({ ok: false, status: 422, json: async () => ({ detail: 'Review the scenario.' }) });
  await current;
  responses[0].resolve(reply({ risk_probability: 20 }));
  await old;
  assert.ok(responses[0].opts.signal.aborted);
  assert.equal(element('sim-results').hidden, true);
  assert.equal(element('sim-status').textContent, 'Review the scenario.');
});

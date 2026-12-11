const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const appSource = fs.readFileSync(path.join(__dirname, '../web/app.js'), 'utf8');
const cohort = [
  { id_student: 80329, code_module: 'CCC', code_presentation: '2014J' },
  { id_student: 80329, code_module: 'DDD', code_presentation: '2014J' },
];

function loadDrawer(fetchResponse) {
  const requests = [];
  const rendered = [];
  const elements = new Map();
  function makeElement() {
    return {
      children: [], listeners: {}, attributes: {}, classList: { add() {}, remove() {}, toggle() {} }, style: {},
      append(...items) { this.children.push(...items); },
      prepend(...items) { this.children.unshift(...items); },
      appendChild(item) { this.append(item); },
      replaceChildren(...items) { this.children = items; },
      addEventListener(name, listener) { this.listeners[name] = listener; },
      setAttribute(name, value) { this.attributes[name] = value; },
      focus() { this.focused = true; },
      set innerHTML(_) { this.children = []; },
      remove() {},
    };
  }
  const tbody = {
    set innerHTML(html) {
      this.html = html;
      this.controls = Array.from(html.matchAll(/data-enrolment-index="(\d+)"/g), match => ({
        dataset: { enrolmentIndex: match[1] },
        addEventListener(event, callback) {
          assert.equal(event, 'click');
          this.click = callback;
        },
      }));
    },
    querySelectorAll() {
      return this.controls;
    },
  };
  elements.set('students-table-body', tbody);
  function get(id) {
    if (!elements.has(id)) elements.set(id, makeElement());
    return elements.get(id);
  }
  const sandbox = vm.createContext({
    window: { location: { origin: 'http://localhost' } },
    document: {
      addEventListener() {},
      createElement: makeElement,
      getElementById: get,
      querySelector: get,
      querySelectorAll: () => [],
    },
    AbortController,
    URLSearchParams,
    fetch(url, { signal } = {}) {
      const request = { url: new URL(url), signal };
      requests.push(request);
      return fetchResponse(request);
    },
    recordDetail: data => rendered.push(data),
    console: { error: (...args) => assert.fail(args.join(' ')) },
  });
  vm.runInContext(appSource + '\nrenderStudentDetail = recordDetail;', sandbox);

  return {
    renderRows: sandbox.renderStudentsTable,
    renderPrediction: sandbox.renderModelPrediction,
    describeSupport: sandbox.describeLearningSupport,
    initFeatures: sandbox.initFeatures,
    tbody, requests, rendered, get,
  };
}

function successfulResponse({ url }) {
  return {
    ok: true,
    json: async () => ({
      student: { code_module: url.searchParams.get('module') },
      risk_probability: 20,
      risk_tier: url.pathname.startsWith('/api/lstm-predict/') ? 'On Track' : 'Low Risk',
    }),
  };
}

test('both cohort controls carry the selected key through all three drawer requests', async () => {
  const { renderRows, tbody, requests } = loadDrawer(successfulResponse);
  const encodedRow = { id_student: 6516, code_module: 'A&B', code_presentation: '2014+' };
  renderRows([...cohort, encodedRow]);
  const [cccLink, , , dddButton, encodedLink] = tbody.querySelectorAll();
  await cccLink.click();
  await dddButton.click();
  await encodedLink.click();

  assert.deepEqual(requests.map(({ url }) => url.pathname + url.search), [
    '/api/student/80329?module=CCC&presentation=2014J',
    '/api/model-predict/80329?module=CCC&presentation=2014J',
    '/api/lstm-predict/80329?module=CCC&presentation=2014J',
    '/api/student/80329?module=DDD&presentation=2014J',
    '/api/model-predict/80329?module=DDD&presentation=2014J',
    '/api/lstm-predict/80329?module=DDD&presentation=2014J',
    '/api/student/6516?module=A%26B&presentation=2014%2B',
    '/api/model-predict/6516?module=A%26B&presentation=2014%2B',
    '/api/lstm-predict/6516?module=A%26B&presentation=2014%2B',
  ]);
});

test('a late detail response cannot replace the newly selected enrolment', async () => {
  let completeFirstDetail;
  const { renderRows, tbody, requests, rendered } = loadDrawer(request => {
    if (request.url.searchParams.get('module') === 'CCC') {
      return new Promise(resolve => { completeFirstDetail = () => resolve(successfulResponse(request)); });
    }
    return successfulResponse(request);
  });
  renderRows(cohort);
  const [cccLink, , dddLink] = tbody.querySelectorAll();

  const firstClick = cccLink.click();
  await dddLink.click();
  completeFirstDetail();
  await firstClick;

  assert.equal(requests[0].signal.aborted, true);
  assert.equal(requests.filter(({ url }) => url.searchParams.get('module') === 'CCC').length, 1);
  assert.deepEqual(rendered.map(data => data.student.code_module), ['DDD']);
});

test('cohort outcomes and model-specific prediction criteria have distinct labels', () => {
  const { renderRows, tbody, renderPrediction, get } = loadDrawer(successfulResponse);
  renderRows([{ ...cohort[0], final_result: 'Pass', target_at_risk: 0 }]);
  renderPrediction({
    model_artifact: 'risk_classifier.joblib', risk_probability: 90.7, risk_tier: 'Critical Risk',
    risk_tier_boundaries_percent: { moderate: 25, elevated: 45, critical: 70 },
  });
  renderPrediction({
    model_artifact: 'lstm_risk_classifier.pt', risk_probability: 50, risk_tier: 'On Track',
    classification_threshold: 0.5,
  }, true);

  assert.match(tbody.html, /class="risk-pill safe">Pass</);
  assert.doesNotMatch(tbody.html, /On track/);
  const [xgb, lstm] = get('modal-drawer-body').children.map(card => card.children.map(item => item.textContent).join(' '));
  assert.match(xgb, /risk_classifier\.joblib.*90\.7% · Critical Risk.*Rounded score tiers.*Critical ≥70%/);
  assert.match(lstm, /lstm_risk_classifier\.pt.*50\.0% · On Track.*unrounded score of 50%/);
  assert.match(lstm, /VTU students/);
});

test('feature catalog preserves manifest order and searches definitions within a family', async () => {
  const features = ['days_cutoff_to_course_end', 'vle_clicks_wk0'];
  const { initFeatures, get } = loadDrawer(() => ({
    ok: true,
    json: async () => ({
      feature_columns: features,
      feature_groups: { registration: [features[0]], vle: [features[1]] },
      feature_descriptions: { [features[0]]: 'Scheduled days remaining', [features[1]]: 'Course days 0–6' },
    }),
  }));
  await initFeatures();
  const list = get('features-list-container');
  assert.equal(list.children[0].children[1].textContent, 'Scheduled days remaining');
  assert.equal(list.children[1].children[0].children[1].textContent, 'VLE engagement');
  const family = get('filter-feature-family');
  const search = get('search-features-input');
  assert.equal(get('features-counter-badge').textContent, '2 of 2 predictors');
  family.value = 'registration';
  search.oninput({ type: 'input', target: { value: 'scheduled days' } });
  assert.equal(list.children.length, 1);
  assert.equal(list.children[0].children[0].children[0].textContent, features[0]);
  search.oninput({ type: 'input', target: { value: 'Course days 0–6' } });
  assert.equal(get('features-counter-badge').textContent, 'No predictors match these filters.');
});

test('learning support distinguishes agreement, different levels of concern, and missing models', () => {
  const { describeSupport } = loadDrawer(successfulResponse);
  assert.match(describeSupport('Low Risk', 'On Track'), /routine check-ins/);
  assert.match(describeSupport('Critical Risk', 'At Risk'), /Both models flag/);
  assert.match(describeSupport('Elevated Risk', 'On Track'), /different levels of concern.*Keep the scores separate/);
  assert.match(describeSupport('Low Risk', 'At Risk'), /different levels of concern/);
  assert.match(describeSupport('Moderate Risk', 'On Track'), /monitoring.*On Track/);
  assert.match(describeSupport('Low Risk', null), /Weekly LSTM is unavailable/);
  assert.match(describeSupport(null, 'At Risk'), /XGBoost is unavailable/);
  assert.match(describeSupport(null, null), /Both predictions are unavailable/);
});

test('low risk still offers learning support and navigation passes no enrolment data', async () => {
  const { renderRows, tbody, get, requests } = loadDrawer(successfulResponse);
  renderRows(cohort);
  await tbody.querySelectorAll()[0].click();
  const [, support] = get('modal-drawer-body').children;
  assert.match(support.children[1].textContent, /routine check-ins/);
  assert.match(support.children[2].textContent, /OULAD demonstration enrolment.*separate VTU learning session/);
  get('cn-resume-btn').hidden = true;
  support.children[3].listeners.click();
  assert.equal(get('cn-learning-title').focused, true);
  assert.equal(requests.length, 3);
  assert.ok(requests.every(request => request.signal.aborted));
});

test('one failed model leaves the valid card and navigation available', async () => {
  const { renderRows, tbody, get } = loadDrawer(request => request.url.pathname.includes('lstm-predict')
    ? { ok: false } : successfulResponse(request));
  renderRows(cohort);
  await tbody.querySelectorAll()[0].click();
  const [grid, support] = get('modal-drawer-body').children;
  assert.equal(grid.children[0].children[0].id, 'model-prediction-section');
  assert.match(grid.children[1].children[0].children[1].textContent, /Prediction unavailable/);
  assert.match(support.children[1].textContent, /Weekly LSTM is unavailable/);
  get('cn-resume-btn').hidden = false;
  support.children[3].listeners.click();
  assert.equal(get('cn-resume-btn').focused, true);
});

test('late model responses cannot replace cards or interpretation for a newer enrolment', async () => {
  const completions = [];
  const { renderRows, tbody, get, requests } = loadDrawer(request => {
    if (request.url.searchParams.get('module') === 'CCC' && !request.url.pathname.includes('/api/student/')) {
      return new Promise(resolve => completions.push(() => resolve({ ok: true, json: async () => ({
        risk_probability: 92, risk_tier: request.url.pathname.includes('lstm') ? 'At Risk' : 'Critical Risk',
      }) })));
    }
    return successfulResponse(request);
  });
  renderRows(cohort);
  const [first, , second] = tbody.querySelectorAll();
  const old = first.click();
  await new Promise(setImmediate);
  assert.equal(completions.length, 2);
  await second.click();
  const body = get('modal-drawer-body');
  const latest = body.children.slice();
  completions.forEach(resolve => resolve());
  await old;
  assert.deepEqual(body.children, latest);
  assert.match(latest[1].children[1].textContent, /routine check-ins/);
  assert.ok(requests.filter(r => r.url.searchParams.get('module') === 'CCC').every(r => r.signal.aborted));
});

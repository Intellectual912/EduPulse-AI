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
      children: [], listeners: {}, classList: { add() {}, remove() {} }, style: {},
      append(...items) { this.children.push(...items); },
      appendChild(item) { this.append(item); },
      replaceChildren(...items) { this.children = items; },
      addEventListener(name, listener) { this.listeners[name] = listener; },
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
      risk_tier: 'Low Risk',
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

test('feature catalog uses manifest descriptions, counts and family search', async () => {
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
  assert.equal(get('[data-family="vle"] .family-count').textContent, '1 predictor');
  get('search-features-input').listeners.input({ target: { value: 'course timing' } });
  assert.equal(list.children.length, 1);
  assert.equal(list.children[0].children[0].children[0].textContent, features[0]);
});

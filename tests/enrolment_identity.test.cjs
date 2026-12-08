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
    return { classList: { add() {}, remove() {} }, style: {}, append() {}, appendChild() {}, remove() {} };
  }
  const tbody = {
    set innerHTML(html) {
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
  const sandbox = vm.createContext({
    window: { location: { origin: 'http://localhost' } },
    document: {
      addEventListener() {},
      createElement: makeElement,
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, makeElement());
        return elements.get(id);
      },
    },
    AbortController,
    URLSearchParams,
    fetch(url, { signal }) {
      const request = { url: new URL(url), signal };
      requests.push(request);
      return fetchResponse(request);
    },
    recordDetail: data => rendered.push(data),
    console: { error: (...args) => assert.fail(args.join(' ')) },
  });
  vm.runInContext(appSource + '\nrenderStudentDetail = recordDetail;', sandbox);

  return { renderRows: sandbox.renderStudentsTable, tbody, requests, rendered };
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

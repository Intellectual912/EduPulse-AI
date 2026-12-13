const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const app = readFileSync(path.join(__dirname, '../web/app.js'), 'utf8');
const question = 'How does TCP manage congestion?';
const answer = '## Congestion control\n\nTCP adjusts its window — cwnd ≤ capacity.';
const fixture = { answer, sources: [{ source: 'Networking Notes.pdf', page: 42 }] };
const respond = data => ({ ok: true, json: async () => data });

function element(tag) {
  const classes = new Set();
  return {
    tag,
    hidden: false,
    disabled: false,
    children: [],
    dataset: {},
    attributes: {},
    listeners: {},
    addEventListener(name, callback) { this.listeners[name] = callback; },
    dispatchEvent(event) { return this.listeners[event.type]?.(event); },
    classList: {
      remove(name) { classes.delete(name); },
      toggle(name, enabled) { if (enabled) classes.add(name); else classes.delete(name); },
      contains(name) { return classes.has(name); },
    },
    getAttribute(name) { return this.attributes[name]; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    focus() { this.focused = true; },
    setSelectionRange(start, end) { this.selection = [start, end]; },
    append(...children) { this.children.push(...children); },
    appendChild(child) { this.append(child); },
    replaceChildren(...children) { this.children = children; },
    querySelectorAll(tagName) { return this.children.flatMap(child =>
      child.tag === tagName ? [child] : child.querySelectorAll?.(tagName) || []); },
    set innerHTML(_) { assert.fail('Textbook AI must append a sanitized fragment or render text'); },
    set textContent(text) { this.text = text; this.children = []; },
    get textContent() { return this.text; },
  };
}

function setup({ load = () => respond(fixture), marked, DOMPurify, copy, diagnostic = false, confirm = () => true,
  capabilities = { generation_enabled: true, index_available: true, subjects: [] } } = {}) {
  const elements = new Map();
  const requests = [];
  const get = id => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  };
  const sandbox = vm.createContext({
    window: { location: { origin: 'http://localhost' }, marked, DOMPurify, confirm },
    document: {
      getElementById: get, createElement: element, addEventListener() {},
      querySelectorAll(selector) {
        if (selector === '.nav-tab') return [get('tab-btn-textbook')];
        if (selector === '.tab-panel') return [get('panel-textbook'), get('panel-knowledge-tracing')];
        return [];
      },
    },
    Event,
    AbortController,
    navigator: { clipboard: { writeText: copy } },
    fetch(url, options) {
      if (url.endsWith('/api/rag/capabilities')) return respond(capabilities);
      requests.push({ url, options });
      return load(url, options);
    },
  });
  get('rag-question').value = question;
  get('rag-subject').value = 'Computer Networks';
  get('tab-btn-textbook').setAttribute('data-tab', 'textbook');
  get('panel-textbook').id = 'panel-textbook';
  get('panel-knowledge-tracing').id = 'panel-knowledge-tracing';
  get('cn-module-select').options = [{ value: '1' }, { value: '2' }];
  get('cn-plan-minutes').value = '30';
  vm.runInContext(app + '\ninitTextbookAI();', sandbox);
  if (diagnostic) vm.runInContext('initKnowledgeTracing();', sandbox);
  const event = { preventDefault() {} };
  return { get, requests, openLearningSupport: sandbox.openLearningSupport,
    submit: () => get('rag-form').listeners.submit(event) };
}

for (const [payload, mode, status] of [
  [{ provider: 'Groq', fallback: false, generation_mode: 'primary' }, 'primary', 'Generated with Groq.'],
  [{ provider: 'OpenRouter (Backup)', fallback: true, generation_mode: 'backup' }, 'backup',
    'Generated with OpenRouter, the backup provider.'],
  [{ provider: 'Textbook Retrieval Only', fallback: true, generation_mode: 'retrieval_only' }, 'retrieval_only',
    'Answer generation is unavailable. Showing retrieved passages.'],
  [{ provider: 'OpenRouter (Backup)', fallback: true }, 'backup',
    'Generated with OpenRouter, the backup provider.'],
]) {
  test('reports the ' + mode + (payload.generation_mode ? ' result' : ' result from a legacy response'), async () => {
    const { get, requests, submit } = setup({ load: () => respond({ ...fixture, ...payload }) });
    await submit();

    assert.equal(get('rag-status').dataset.state, mode);
    assert.equal(get('rag-status').textContent, status);
    assert.equal(get('rag-submitted-question').textContent, question);
    assert.equal(get('rag-answer').hidden, false);
    assert.equal(get('rag-answer').textContent, answer);
    assert.equal(requests[0].url, 'http://localhost/api/rag/ask');
    assert.deepEqual(JSON.parse(requests[0].options.body), { question, subject: 'Computer Networks', top_k: 5 });
  });
}

test('appends a sanitized Markdown fragment and renders deduplicated references as text', async () => {
  const file = '<notes>.pdf';
  const renderedTable = { before(wrapper) { this.wrapper = wrapper; } };
  const codeBlock = {};
  const unsafeLink = element('a');
  unsafeLink.setAttribute('href', 'javascript:alert(1)');
  const fragment = { nodeType: 11, querySelectorAll(tag) {
    return tag === 'table' ? [renderedTable] : tag === 'pre' ? [codeBlock] : [unsafeLink];
  } };
  const marked = { parse(text, options) {
    assert.equal(text, answer);
    assert.equal(options.gfm, true);
    return '<h2>Congestion control</h2>';
  } };
  const DOMPurify = { sanitize(markup, options) {
    assert.equal(markup, '<h2>Congestion control</h2>');
    assert.equal(options.RETURN_DOM_FRAGMENT, true);
    assert.equal(options.ALLOWED_TAGS.includes('table'), true);
    assert.equal(options.ALLOWED_TAGS.includes('img'), false);
    return fragment;
  } };
  const { get, submit } = setup({
    marked, DOMPurify, load: () => respond({
      ...fixture, sources: [{ source: file, page: 42 }, { source: file, page: '42' }, { source: file, page: 'bad' }],
    }),
  });
  await submit();

  assert.deepEqual(get('rag-answer').children, [fragment]);
  assert.equal(get('rag-answer').dataset.format, 'markdown');
  assert.equal(renderedTable.wrapper.tabIndex, 0);
  assert.equal(codeBlock.tabIndex, 0);
  assert.equal(unsafeLink.getAttribute('href'), undefined);
  assert.equal(get('rag-references').hidden, false);
  assert.deepEqual(get('rag-sources').children.map(item => item.children.map(label => label.textContent)), [
    [file, 'PDF page 42'], [file, 'PDF page unavailable'],
  ]);
});

test('uses text if the sanitizer is missing or fails', async () => {
  const markup = '<img src="sample.png"> — ∑';
  for (const DOMPurify of [undefined, { sanitize() { throw new Error('Unavailable'); } }]) {
    const { get, submit } = setup({
      load: () => respond({ answer: markup }),
      marked: { parse: text => text },
      DOMPurify,
    });
    await submit();

    assert.equal(get('rag-answer').dataset.format, 'plain');
    assert.equal(get('rag-answer').textContent, markup);
    assert.deepEqual(get('rag-answer').children, []);
    assert.equal(get('rag-references').hidden, true);
  }
});

test('citation status distinguishes matching metadata from claim support and retrieved pages', async () => {
  const { get, submit } = setup({
    load: () => respond({
      ...fixture,
      citation_validation: { status: 'matched', matched: fixture.sources, unmatched: [] },
    }),
  });
  await submit();

  const status = get('rag-citation-status');
  assert.equal(status.dataset.state, 'matched');
  assert.equal(status.hidden, false);
  assert.match(status.children[0].textContent, /matches the supplied page metadata/);
  assert.match(status.children[0].textContent, /Check the passages for claim support/);
  assert.equal(get('rag-sources').children[0].children[1].textContent, 'PDF page 42');
});

test('unmatched references render as text and do not replace the retrieved page', async () => {
  const invalid = '[Source: <img src=x onerror=alert(1)>.pdf, PDF page: 911]';
  const { get, submit } = setup({
    load: () => respond({
      ...fixture, answer: answer + '\n\n' + invalid, generation_mode: 'backup',
      citation_validation: {
        status: 'unmatched', matched: [], unmatched: [{ reference: invalid, reason: 'unknown_source' }],
      },
    }),
  });
  await submit();

  const status = get('rag-citation-status');
  assert.equal(status.dataset.state, 'unmatched');
  assert.match(status.children[0].textContent, /could not be matched/);
  assert.equal(status.children[1].children[0].textContent, invalid);
  assert.equal(get('rag-status').dataset.state, 'backup');
  assert.equal(get('rag-sources').children[0].children[1].textContent, 'PDF page 42');
  assert.match(get('rag-answer').textContent, /911/);
});

test('missing citation warning clears for a new request and an insufficient response', async () => {
  let resolveNext;
  let requested = false;
  const { get, submit } = setup({
    load() {
      if (requested) return new Promise(resolve => { resolveNext = resolve; });
      requested = true;
      return respond({ ...fixture, citation_validation: { status: 'missing', matched: [], unmatched: [] } });
    },
  });
  await submit();
  const status = get('rag-citation-status');
  assert.equal(status.hidden, false);
  assert.match(status.children[0].textContent, /No citations in the requested/);

  const pending = submit();
  assert.equal(status.hidden, true);
  resolveNext(respond({
    ...fixture, generation_mode: 'primary', grounding_status: 'insufficient_sources',
    citation_validation: { status: 'not_applicable', matched: [], unmatched: [] },
  }));
  await pending;
  assert.equal(status.hidden, false);
  assert.match(status.children[0].textContent, /reports insufficient source evidence/);
});

test('retrieval-only status distinguishes no usable evidence from retrieved passages', async () => {
  const { get, submit } = setup({
    load: () => respond({
      ...fixture, sources: [], generation_mode: 'retrieval_only', grounding_status: 'insufficient_sources',
      citation_validation: { status: 'not_applicable', matched: [], unmatched: [] },
    }),
  });
  await submit();

  assert.match(get('rag-status').textContent, /No usable passages/);
  assert.equal(get('rag-citation-status').hidden, true);
  assert.equal(get('rag-references').hidden, true);
});

test('an incomplete comparison shows the evidence gap and keeps its available references', async () => {
  const { get, submit } = setup({
    load: () => respond({
      ...fixture, generation_mode: 'retrieval_only', grounding_status: 'insufficient_sources',
      citation_validation: { status: 'not_applicable', matched: [], unmatched: [] },
    }),
  });
  await submit();

  assert.match(get('rag-status').textContent, /do not cover the full question/);
  assert.equal(get('rag-references').hidden, false);
});

test('reports invalid input and loading, copies a successful answer, and clears stale content on error', async () => {
  let resolveFirst;
  let first = true;
  let copied = '';
  const { get, requests, submit } = setup({
    load() {
      if (first) {
        first = false;
        return new Promise(resolve => { resolveFirst = resolve; });
      }
      return { ok: false, json: async () => ({ detail: 'Please try again shortly.' }) };
    },
    copy: async text => { copied = text; },
  });
  get('rag-question').value = '  ';
  await submit();
  assert.equal(get('rag-question-error').hidden, false);
  assert.equal(get('rag-question').focused, true);
  assert.equal(requests.length, 0);

  get('rag-question').value = question;
  get('rag-question').listeners.input();
  const pending = submit();
  assert.equal(get('rag-status').dataset.state, 'loading');
  assert.equal(get('rag-ask-btn').disabled, true);
  assert.equal(get('rag-copy-btn').hidden, true);
  resolveFirst(respond(fixture));
  await pending;
  await get('rag-copy-btn').listeners.click();
  assert.equal(copied, answer);
  assert.equal(get('rag-copy-status').textContent, 'Answer copied.');

  await submit();
  assert.equal(get('rag-status').dataset.state, 'error');
  assert.equal(get('rag-status').textContent, 'Please try again shortly.');
  assert.equal(get('rag-answer').hidden, true);
  assert.equal(get('rag-references').hidden, true);
  assert.equal(get('rag-ask-btn').disabled, false);
});

const practicePrompt = 'Give me a self-check about TCP Congestion Control using a new example.';
const coachingReport = {
  mastery_report: [],
  prerequisite_report: [],
  coaching_recommendations: [{
    kind: 'study', concept_id: 'target', concept_name: 'TCP Congestion Control', module: 4,
    reason: 'Two attempts below the threshold.', prompt: practicePrompt,
  }, {
    kind: 'assessment', concept_name: 'TCP/IP Protocol Suite', module: 1,
    reason: 'No attempts in this session.', action: 'Assess in a Module 1 diagnostic.',
  }],
};

function setupCoaching(loadReport, { loadPlan, submitAnswer, loadPractice, confirm, startSession } = {}) {
  let sessions = 0;
  return setup({
    diagnostic: true,
    confirm,
    load(url, options) {
      const pathname = new URL(url).pathname;
      if (pathname === '/api/cn-knowledge-tracing/modules') {
        return respond({ modules: [{ module: 1, question_count: 1 }, { module: 2, question_count: 1 }] });
      }
      if (pathname === '/api/cn-knowledge-tracing/sessions') {
        sessions++;
        return startSession?.(sessions) ?? respond({
          session_id: 'session-' + sessions,
          questions: [{ question_id: 'example', question: 'A practice question', options: { A: 'Option' } }],
        });
      }
      if (pathname.endsWith('/mastery')) return loadReport?.() ?? respond(coachingReport);
      if (pathname.endsWith('/study-plan')) return loadPlan(pathname, JSON.parse(options.body));
      if (pathname.includes('/practice')) return loadPractice(pathname, JSON.parse(options.body));
      if (pathname.endsWith('/answer')) return submitAnswer();
      if (pathname === '/api/rag/ask') return respond(fixture);
      assert.fail('Unexpected request ' + pathname);
    },
  });
}

test('capability metadata disables generation while an example remains an editable draft', async () => {
  const { get, submit, requests } = setup({ capabilities: {
    generation_enabled: false, index_available: true, max_question_length: 2000,
    embedding_model: 'all-MiniLM-L6-v2',
    subjects: [{ subject: 'Computer Networks', scope: 'Overview', example: 'Explain a protocol.', documents: [] }],
  } });
  await new Promise(setImmediate);
  assert.match(get('rag-capability').textContent, /generation is disabled/);
  get('rag-example').listeners.click();
  await submit();
  assert.equal(get('rag-question').value, 'Explain a protocol.');
  assert.equal(get('rag-ask-btn').disabled, true);
  assert.equal(requests.length, 0);
});

test('a subject change supersedes a pending answer even if its result arrives later', async () => {
  let finish;
  const { get, submit, requests } = setup({ load: () => new Promise(resolve => { finish = resolve; }) });
  const pending = submit();
  get('rag-subject').value = 'Theory of Computation';
  get('rag-subject').dispatchEvent(new Event('change'));
  assert.equal(requests[0].options.signal.aborted, true);
  finish(respond(fixture));
  await pending;
  assert.equal(get('rag-answer').hidden, true);
  assert.match(get('rag-status').textContent, /Stopped waiting/);
});

test('viewing progress preserves the current option and never records an answer', async () => {
  const { get, requests } = setupCoaching(() => respond({ evidence_revision: 0, mastery_report: [] }));
  await new Promise(setImmediate);
  await get('cn-start-btn').listeners.click();
  const radio = get('cn-answer-options').children[0].children[0];
  radio.checked = true;
  radio.listeners.change();
  await get('cn-view-progress').listeners.click();
  assert.equal(get('cn-question-container').hidden, true);
  assert.equal(get('cn-coaching').hidden, true);
  get('cn-return-diagnostic').listeners.click();
  assert.equal(get('cn-answer-options').children[0].children[0], radio);
  assert.equal(radio.checked, true);
  assert.equal(get('cn-submit-answer-btn').disabled, false);
  assert.equal(requests.filter(item => item.url.endsWith('/answer')).length, 0);
});

test('targeted assessment preserves the ordered draft and skips an already accepted item', async () => {
  let revision = 1;
  const activity = { kind: 'assessment', concept_id: 'target', concept_name: 'Target', module: 1,
    remaining_questions: 1, in_session_scope: true, reason: 'One item remains.', action: 'Assess the target.' };
  const { get, requests } = setupCoaching(() => respond({ evidence_revision: revision, mastery_report: [],
    coaching_recommendations: [activity] }), {
    startSession: () => respond({session_id: 'session-1', questions: [
      { question_id: 'normal', question: 'Normal item', concept_id: 'ordered', options: { A: 'First choice' } },
      { question_id: 'target-item', question: 'Target item', concept_id: 'target', options: { B: 'Second choice' } },
    ]}),
    submitAnswer: () => respond({ correct: true, correct_option: 'B', explanation: 'Good.', evidence_revision: ++revision }),
  });
  await new Promise(setImmediate);
  await get('cn-start-btn').listeners.click();
  get('cn-answer-options').children[0].children[0].listeners.change();
  await get('cn-view-progress').listeners.click();
  get('cn-coaching-list').children[0].children[3].listeners.click();
  assert.equal(get('cn-question-text').textContent, 'Target item');
  assert.match(get('cn-question-meta').textContent, /Targeted evidence/);
  get('cn-answer-options').children[0].children[0].listeners.change();
  await get('cn-submit-answer-btn').listeners.click();
  await get('cn-submit-answer-btn').listeners.click();
  assert.equal(get('cn-question-text').textContent, 'Normal item');
  assert.equal(get('cn-answer-options').children[0].children[0].checked, true);
  assert.match(get('cn-question-meta').textContent, /1 of 2 answered/);
  const posts = requests.filter(request => request.url.endsWith('/answer'));
  assert.equal(posts.length, 1);
  assert.equal(JSON.parse(posts[0].options.body).question_id, 'target-item');
});

function plannerResult(pathname, inputs, overrides = {}) {
  return {
    ...inputs, session_id: pathname.split('/').at(-2), evidence_revision: 0,
    allocated_minutes: 10, remaining_minutes: inputs.available_minutes - 10,
    activities: [{
      kind: 'reinforcement', concept_id: 'target', concept_name: 'TCP Congestion Control', module: 4,
      in_session_scope: true,
      minutes: 10, reason: 'Evidence supports a self-check.', prompt: practicePrompt,
    }],
    deferred: [], ...overrides,
  };
}

async function openPlanner(context) {
  await new Promise(setImmediate);
  await context.get('cn-start-btn').listeners.click();
  await context.get('cn-view-progress').listeners.click();
  return () => context.get('cn-plan-form').listeners.submit({ preventDefault() {} });
}

test('the plan preserves local planning inputs and prepares an editable prompt without a provider call', async () => {
  const context = setupCoaching(null, {
    loadPlan: (pathname, inputs) => respond(plannerResult(pathname, inputs)),
  });
  const { get, requests, submit } = context;
  const generate = await openPlanner(context);
  const now = new Date();
  const localDate = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map(part => String(part).padStart(2, '0')).join('-');
  assert.equal(get('cn-plan-date').value, localDate);
  assert.equal(get('cn-plan-minutes').value, '30');
  get('cn-plan-date').value = '2026-12-18';
  get('cn-plan-minutes').value = '45';
  await generate();
  const planRequest = requests.find(request => request.url.endsWith('/study-plan'));
  assert.match(planRequest.url, /session-1\/study-plan$/);
  assert.deepEqual(JSON.parse(planRequest.options.body), { study_date: '2026-12-18', available_minutes: 45 });
  assert.match(get('cn-plan-summary').textContent, /45 min available.*10 min planned.*35 min unallocated/);
  get('cn-plan-activities').children[0].children.at(-1).listeners.click();
  assert.equal(get('rag-question').value, practicePrompt);
  assert.match(get('rag-study-purpose').textContent, /TCP Congestion Control/);
  assert.equal(get('rag-orientation').hidden, true);
  assert.equal(get('rag-subject').value, 'Computer Networks');
  assert.equal(get('rag-question').focused, true);
  assert.equal(requests.filter(request => request.url.endsWith('/api/rag/ask')).length, 0);

  get('rag-question').value += ' Show a concrete example.';
  await submit();
  const rag = requests.filter(request => request.url.endsWith('/api/rag/ask'));
  assert.equal(rag.length, 1);
  assert.deepEqual(JSON.parse(rag[0].options.body), {
    question: practicePrompt + ' Show a concrete example.', subject: 'Computer Networks', top_k: 5,
  });
  await get('cn-start-btn').listeners.click();
  assert.equal(get('cn-plan-date').value, '2026-12-18');
  assert.equal(get('cn-plan-minutes').value, '45');
});

for (const change of ['date', 'duration', 'new session', 'new evidence']) {
  test(`ignores a delayed study plan after ${change} changes`, async () => {
    let respondLater;
    let numberOfPlans = 0;
    const context = setupCoaching(null, {
      loadPlan(pathname, inputs) {
        if (++numberOfPlans > 1) return respond(plannerResult(pathname, inputs, { evidence_revision: 1 }));
        return new Promise(resolve => { respondLater = () => resolve(respond(plannerResult(pathname, inputs))); });
      },
      submitAnswer: () => respond({ evidence_revision: 1, correct: true, mastery_percentage: 60 }),
    });
    const { get, requests } = context;
    const generate = await openPlanner(context);
    const loading = generate();
    const initialRequest = requests.at(-1);

    if (change === 'date' || change === 'duration') {
      get(change === 'date' ? 'cn-plan-date' : 'cn-plan-minutes').value = change === 'date' ? '2026-12-18' : '15';
      get('cn-plan-form').listeners.input();
    } else if (change === 'new session') {
      await get('cn-start-btn').listeners.click();
    } else {
      get('cn-answer-options').children[0].children[0].listeners.change();
      await get('cn-submit-answer-btn').listeners.click();
      assert.match(get('cn-plan-status').textContent, /New diagnostic evidence/);
    }

    respondLater();
    await loading;
    assert.equal(initialRequest.options.signal.aborted, true);
    assert.equal(get('cn-plan-result').hidden, true);
    assert.equal(get('cn-plan-activities').children.length, 0);
    if (change === 'new evidence') {
      await generate();
      assert.equal(get('cn-plan-result').hidden, false);
    }
  });
}

test('the planner displays an empty budget honestly and can retry after a request error', async () => {
  let plans = 0;
  const context = setupCoaching(null, {
    loadPlan(pathname, inputs) {
      return ++plans === 1 ? { ok: false, status: 500 } : respond(plannerResult(pathname, inputs, {
        activities: [], allocated_minutes: 0, remaining_minutes: inputs.available_minutes,
      }));
    },
  });
  const generate = await openPlanner(context);
  await generate();
  assert.equal(context.get('cn-plan-status').dataset.state, 'error');
  assert.equal(context.get('cn-plan-generate').disabled, false);
  await generate();
  assert.equal(context.get('cn-plan-status').dataset.state, 'empty');
  assert.match(context.get('cn-plan-summary').textContent, /0 min planned.*30 min unallocated/);
});

test('coaching opens an editable Computer Networks prompt with no RAG request until submission', async () => {
  const { get, requests, submit } = setupCoaching();
  await new Promise(setImmediate);
  get('rag-subject').value = 'Information Retrieval';
  await get('cn-start-btn').listeners.click();
  await get('cn-view-progress').listeners.click();
  const [study, assessment] = get('cn-coaching-list').children;
  assert.equal(study.children[2].textContent, 'Study with Textbook AI');
  assert.equal(assessment.children[2].tag, 'p');
  assert.equal(assessment.children[2].textContent, 'Assess in a Module 1 diagnostic.');

  study.children[2].listeners.click();
  assert.equal(get('panel-textbook').classList.contains('active'), true);
  assert.equal(get('tab-btn-textbook').getAttribute('aria-current'), 'page');
  assert.equal(get('rag-subject').value, 'Computer Networks');
  assert.equal(get('rag-question').value, practicePrompt);
  assert.equal(get('rag-question').focused, true);
  assert.deepEqual(get('rag-question').selection, [0, 0]);
  assert.equal(get('rag-study-draft').hidden, false);
  assert.equal(requests.filter(request => request.url.endsWith('/api/rag/ask')).length, 0);

  const edited = practicePrompt + ' Use a small example.';
  get('rag-question').value = edited;
  get('rag-question').dispatchEvent(new Event('input'));
  await submit();
  const ragRequests = requests.filter(request => request.url.endsWith('/api/rag/ask'));
  assert.equal(ragRequests.length, 1);
  assert.deepEqual(JSON.parse(ragRequests[0].options.body), {
    question: edited, subject: 'Computer Networks', top_k: 5,
  });
  assert.equal(get('rag-answer').textContent, answer);
});

test('cancelling an unedited study prompt restores the prior direct question', async () => {
  const { get, requests } = setupCoaching();
  await new Promise(setImmediate);
  get('rag-subject').value = 'Theory of Computation';
  await get('cn-start-btn').listeners.click();
  await get('cn-view-progress').listeners.click();
  get('cn-coaching-list').children[0].children[2].listeners.click();
  get('rag-cancel-study-draft').listeners.click();

  assert.equal(get('rag-question').value, question);
  assert.equal(get('rag-subject').value, 'Theory of Computation');
  assert.equal(get('rag-study-draft').hidden, true);
  assert.equal(requests.some(request => request.url.endsWith('/api/rag/ask')), false);
});

test('a new diagnostic clears recommendations and ignores a late report from the old session', async () => {
  let resolveOld;
  let reports = 0;
  const { get, requests } = setupCoaching(() => {
    if (++reports === 1) return respond(coachingReport);
    return new Promise(resolve => { resolveOld = resolve; });
  });
  await new Promise(setImmediate);
  await get('cn-start-btn').listeners.click();
  await get('cn-view-progress').listeners.click();
  get('cn-coaching-list').children[0].children[2].listeners.click();
  const late = get('cn-view-progress').listeners.click();
  await get('cn-start-btn').listeners.click();
  resolveOld(respond(coachingReport));
  await late;

  assert.equal(get('cn-coaching').hidden, true);
  assert.equal(get('cn-mastery-container').hidden, true);
  assert.equal(get('cn-coaching-list').children.length, 0);
  assert.equal(get('rag-question').value, question);
  assert.equal(get('rag-study-draft').hidden, true);
  assert.equal(requests.findLast(request => request.url.endsWith('/mastery')).options.signal.aborted, true);
  assert.equal(requests.some(request => request.url.endsWith('/api/rag/ask')), false);
});

const generatedQuestion = {
  session_id: 'session-1', item_id: 'example-item', status: 'ready', concept_id: 'target', module: 4,
  question: 'Does <img src=x onerror=alert(1)> run as HTML?',
  options: { A: '<em>First</em>', B: 'Second', C: 'Third', D: 'Fourth' },
};
const practiceFeedback = {
  item_id: 'example-item', correct: false, correct_option: 'B', explanation: '<script>verbatim</script>',
  learning_objective: 'Distinguish the two cases.',
  sources: [{ source: '<img> Textbook.pdf', page: 42, passage_id: 'chunk_001' }],
};

test('practice opens from the plan, generates only on demand, grades using the item ID, and renders plain text', async () => {
  const context = setupCoaching(null, {
    loadPlan: (pathname, inputs) => respond(plannerResult(pathname, inputs)),
    loadPractice: pathname => respond(pathname.endsWith('/answer') ? practiceFeedback : generatedQuestion),
  });
  const { get, requests } = context;
  const generatePlan = await openPlanner(context);
  await generatePlan();
  get('cn-plan-activities').children[0].children.find(item => item.textContent === 'Practice this concept').listeners.click();
  assert.equal(get('cn-practice').hidden, false);
  assert.equal(get('cn-practice-title').focused, true);
  assert.ok(!requests.some(request => /\/practice|\/api\/rag\/ask/.test(request.url)));
  await get('cn-practice-generate').listeners.click();
  assert.deepEqual(JSON.parse(requests.at(-1).options.body), { concept_id: 'target', module: 4 });
  assert.equal(get('cn-practice-feedback').hidden, true);
  assert.equal(get('cn-practice-check').disabled, true);
  assert.equal(get('cn-practice-prompt').textContent, generatedQuestion.question);
  const firstOption = get('cn-practice-options').children[0];
  assert.equal(firstOption.children[1].textContent, 'A. <em>First</em>');
  firstOption.children[0].listeners.change();
  await get('cn-practice-question').listeners.submit({ preventDefault() {} });
  assert.match(requests.at(-1).url, /practice\/example-item\/answer$/);
  assert.deepEqual(JSON.parse(requests.at(-1).options.body), { selected_option: 'A' });
  assert.equal(get('cn-practice-verdict').textContent, 'Incorrect · Answer B');
  assert.equal(get('cn-practice-explanation').textContent, '<script>verbatim</script>');
  assert.match(get('cn-practice-sources').children[0].textContent, /^<img> Textbook\.pdf · PDF page 42/);
  assert.equal(get('cn-practice-generate').textContent, 'Try another question');
  get('cn-practice-return').listeners.click();
  assert.equal(get('cn-practice').hidden, true);
  assert.equal(get('cn-plan-result').hidden, false);
  assert.equal(get('cn-study-plan-title').focused, true);
  assert.equal(get('rag-question').value, question);
});

for (const [outcome, message, state] of [
  ['insufficient_evidence', /did not provide enough evidence/, 'empty'],
  ['generation_unavailable', /temporarily unavailable/, 'error'],
  ['invalid_response', /could not be checked/, 'error'],
]) {
  test(`practice displays ${outcome} and supports explicit retry`, async () => {
    let count = 0;
    const context = setupCoaching(null, { loadPractice: () => respond(++count === 1
      ? { session_id: 'session-1', status: outcome } : generatedQuestion) });
    await openPlanner(context);
    const { get } = context;
    get('cn-coaching-list').children[0].children[3].listeners.click();
    await get('cn-practice-generate').listeners.click();
    assert.match(get('cn-practice-status').textContent, message);
    assert.equal(get('cn-practice-status').dataset.state, state);
    assert.equal(get('cn-practice-question').hidden, true);
    await get('cn-practice-generate').listeners.click();
    assert.equal(count, 2);
    assert.equal(get('cn-practice-question').hidden, false);
  });
}

for (const change of ['return to plan', 'new session']) {
  test(`practice does not display a late generation response after ${change}`, async () => {
    let finish;
    const context = setupCoaching(null, { loadPractice: () => new Promise(resolve => { finish = resolve; }) });
    await openPlanner(context);
    const { get, requests } = context;
    get('cn-coaching-list').children[0].children[3].listeners.click();
    const pending = get('cn-practice-generate').listeners.click();
    const request = requests.at(-1);
    await get('cn-practice-generate').listeners.click();
    assert.equal(requests.at(-1), request);
    if (change === 'return to plan') get('cn-practice-return').listeners.click();
    else await get('cn-start-btn').listeners.click();
    finish(respond(generatedQuestion));
    await pending;
    assert.equal(request.options.signal.aborted, true);
    assert.equal(get('cn-practice').hidden, true);
    assert.equal(get('cn-practice-question').hidden, true);
  });
}

test('a temporarily busy practice session preserves the selected answer for an explicit retry', async () => {
  let grading = 0;
  const context = setupCoaching(null, { loadPractice: pathname => {
    if (!pathname.endsWith('/answer')) return respond(generatedQuestion);
    if (++grading === 1) return { ok: false, status: 409, json: async () => ({ detail: { code: 'practice_busy' } }) };
    return respond(practiceFeedback);
  } });
  await openPlanner(context);
  const { get, requests } = context;
  get('cn-coaching-list').children[0].children[3].listeners.click();
  await get('cn-practice-generate').listeners.click();
  get('cn-practice-options').children[0].children[0].listeners.change();
  const check = () => get('cn-practice-question').listeners.submit({ preventDefault() {} });
  await check();
  assert.match(get('cn-practice-status').textContent, /wait and check your answer again/i);
  assert.equal(get('cn-practice-question').hidden, false);
  assert.equal(get('cn-practice-check').disabled, false);
  await check();
  assert.deepEqual(requests.filter(r => r.url.endsWith('/answer')).map(r => JSON.parse(r.options.body)),
    [{ selected_option: 'A' }, { selected_option: 'A' }]);
  assert.equal(get('cn-practice-feedback').hidden, false);
});

test('a late grade does not reappear after returning to the plan', async () => {
  let finish;
  const context = setupCoaching(null, { loadPractice: pathname => pathname.endsWith('/answer')
    ? new Promise(resolve => { finish = resolve; }) : respond(generatedQuestion) });
  await openPlanner(context);
  const { get, requests } = context;
  get('cn-coaching-list').children[0].children[3].listeners.click();
  await get('cn-practice-generate').listeners.click();
  get('cn-practice-options').children[0].children[0].listeners.change();
  const pending = get('cn-practice-question').listeners.submit({ preventDefault() {} });
  get('cn-practice-return').listeners.click();
  finish(respond(practiceFeedback));
  await pending;
  assert.equal(requests.at(-1).options.signal.aborted, true);
  assert.equal(get('cn-practice-feedback').hidden, true);
  assert.equal(get('cn-practice-verdict').textContent, '');
});

test('guided learning saves a prediction, delivers hints, and renders revised reasoning as plain text', async () => {
  const context = setupCoaching(null, {
    loadPlan: (pathname, inputs) => respond(plannerResult(pathname, inputs)),
    loadPractice(pathname, body) {
      if (pathname.endsWith('/practice')) return respond({ ...generatedQuestion, mode: 'guided', stage: 'predict', revision: 0 });
      if (body.action === 'reveal') return respond({ ...practiceFeedback, correct: true, stage: 'complete', initial_option: 'A',
        selected_option: 'B', hints_used: 2, initial_reasoning: '<em>Initial</em>', reasoning: '<img> Revised' });
      return respond({ item_id: 'example-item', stage: 'reconsider', revision: body.revision + 1,
        hints_remaining: 2 - body.revision, ...(body.action === 'hint' ? { hint: { text: '<b>Compare alternatives</b>' } } : {}) });
    },
  });
  const { get, requests } = context;
  const generatePlan = await openPlanner(context);
  await generatePlan();
  get('cn-plan-activities').children[0].children.find(item => item.textContent === 'Learn with hints').listeners.click();
  assert.equal(get('cn-practice-title').textContent, 'Guided learning');
  assert.ok(!requests.some(r => r.url.endsWith('/practice')));
  await get('cn-practice-generate').listeners.click();
  assert.equal(JSON.parse(requests.at(-1).options.body).mode, 'guided');
  assert.equal(get('cn-guided-hint').hidden, true);
  assert.equal(get('cn-practice-check').textContent, 'Save prediction');
  const select = index => get('cn-practice-options').children[index].children[0].listeners.change();
  const submit = () => get('cn-practice-question').listeners.submit({ preventDefault() {} });
  select(0);
  get('cn-guided-reasoning').value = '<em>Initial</em>';
  await submit();
  assert.equal(get('cn-practice-verdict').textContent, '');
  assert.equal(get('cn-practice-check').textContent, 'Reveal answer');
  await get('cn-guided-hint').listeners.click();
  await get('cn-guided-hint').listeners.click();
  assert.equal(get('cn-guided-hint').hidden, true);
  assert.equal(get('cn-guided-hints').children[1].textContent, '<b>Compare alternatives</b>');
  select(1);
  get('cn-guided-reasoning').value = '<img> Revised';
  await submit();
  const steps = requests.filter(r => r.url.endsWith('/guide')).map(r => JSON.parse(r.options.body));
  assert.deepEqual(steps, [
    { action: 'predict', revision: 0, selected_option: 'A', reasoning: '<em>Initial</em>' },
    { action: 'hint', revision: 1 }, { action: 'hint', revision: 2 },
    { action: 'reveal', revision: 3, selected_option: 'B', reasoning: '<img> Revised' },
  ]);
  assert.equal(get('cn-guided-summary').textContent, 'You revised from A to B. Hints used: 2.');
  assert.match(get('cn-guided-notes').textContent, /<em>Initial<\/em>[\s\S]*<img> Revised/);
  assert.ok(!requests.some(r => r.url.endsWith('/api/rag/ask')));
  get('cn-practice-return').listeners.click();
  assert.equal(get('cn-plan-result').hidden, false);
  assert.equal(get('cn-guided-notes').textContent, '');
});

test('a delayed guided hint does not appear after leaving the exercise', async () => {
  let release;
  const context = setupCoaching(null, { loadPractice(pathname, body) {
    if (pathname.endsWith('/practice')) return respond({ ...generatedQuestion, mode: 'guided', stage: 'predict', revision: 0 });
    if (body.action === 'predict') return respond({ item_id: 'example-item', stage: 'reconsider', revision: 1, hints_remaining: 2 });
    return new Promise(resolve => { release = resolve; });
  } });
  await openPlanner(context);
  const { get, requests } = context;
  get('cn-coaching-list').children[0].children[4].listeners.click();
  await get('cn-practice-generate').listeners.click();
  get('cn-practice-options').children[0].children[0].listeners.change();
  await get('cn-practice-question').listeners.submit({ preventDefault() {} });
  const pending = get('cn-guided-hint').listeners.click();
  get('cn-practice-return').listeners.click();
  release(respond({ item_id: 'example-item', stage: 'reconsider', revision: 2, hints_remaining: 1, hint: { text: 'Old hint' } }));
  await pending;
  assert.equal(requests.at(-1).options.signal.aborted, true);
  assert.equal(get('cn-guided-hints').children.length, 0);
});

test('opening learning support and changing the next module preserve the active plan and guided exercise', async () => {
  const context = setupCoaching(null, {
    loadPlan: (pathname, inputs) => respond(plannerResult(pathname, inputs)),
    loadPractice: () => respond({ ...generatedQuestion, mode: 'guided', stage: 'predict', revision: 0 }),
  });
  const generate = await openPlanner(context);
  await generate();
  const { get, requests, openLearningSupport } = context;
  const summary = get('cn-plan-summary').textContent;
  get('cn-plan-activities').children[0].children.find(button => button.textContent === 'Learn with hints').listeners.click();
  await get('cn-practice-generate').listeners.click();
  const beforeHandoff = requests.length;
  openLearningSupport();
  assert.equal(get('panel-knowledge-tracing').classList.contains('active'), true);
  assert.equal(get('cn-resume-btn').focused, true);
  assert.equal(requests.length, beforeHandoff);
  get('cn-module-select').value = '2';
  get('cn-module-select').listeners.change();
  get('cn-resume-btn').listeners.click();
  assert.equal(get('cn-practice-title').focused, true);
  assert.equal(get('cn-practice-question').hidden, false);
  assert.equal(get('cn-plan-summary').textContent, summary);
  assert.equal(get('cn-resume-btn').textContent, 'Resume Module 1 session');
  assert.deepEqual(requests.filter(r => r.url.endsWith('/sessions')).map(r => JSON.parse(r.options.body)), [{ module: 1 }]);
});

test('declining or failing a new diagnostic keeps the current session available', async () => {
  let approve = false;
  const context = setupCoaching(null, {
    confirm: () => approve,
    startSession: count => count === 2 ? { ok: false, json: async () => ({ detail: 'Unavailable' }) } : undefined,
    loadPlan: (pathname, inputs) => respond(plannerResult(pathname, inputs)),
  });
  const generate = await openPlanner(context);
  await generate();
  const { get, requests } = context;
  const original = get('cn-plan-summary').textContent;
  get('cn-module-select').value = '2';
  get('cn-module-select').listeners.change();
  const count = requests.length;
  await get('cn-start-btn').listeners.click();
  assert.equal(requests.length, count);
  approve = true;
  await get('cn-start-btn').listeners.click();
  assert.deepEqual(JSON.parse(requests.at(-1).options.body), { module: 2 });
  assert.match(get('cn-session-status').textContent, /displayed progress has been kept/);
  assert.equal(get('cn-plan-result').hidden, false);
  assert.equal(get('cn-plan-summary').textContent, original);
  await generate();
  assert.match(requests.at(-1).url, /session-1\/study-plan$/);
});

test('an expired session reports lost progress without silently starting another diagnostic', async () => {
  const context = setupCoaching(null, {
    loadPlan: () => ({ status: 404, ok: false }),
  });
  const generate = await openPlanner(context);
  const { get, requests } = context;
  await generate();
  assert.match(get('cn-plan-status').textContent, /session expired or is unavailable/);
  assert.match(get('cn-plan-status').textContent, /Progress cannot be restored/i);
  assert.equal(requests.filter(r => r.url.endsWith('/sessions')).length, 1);
  assert.equal(get('cn-resume-btn').textContent, 'Resume Module 1 session');
});

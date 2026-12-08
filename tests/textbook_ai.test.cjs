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

function element() {
  return {
    hidden: false,
    disabled: false,
    children: [],
    dataset: {},
    attributes: {},
    listeners: {},
    addEventListener(name, callback) { this.listeners[name] = callback; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    focus() { this.focused = true; },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    set innerHTML(_) { assert.fail('Textbook AI must append a sanitized fragment or render text'); },
    set textContent(text) { this.text = text; this.children = []; },
    get textContent() { return this.text; },
  };
}

function setup({ load = () => respond(fixture), marked, DOMPurify, copy } = {}) {
  const elements = new Map();
  const requests = [];
  const get = id => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  };
  const sandbox = vm.createContext({
    window: { location: { origin: 'http://localhost' }, marked, DOMPurify },
    document: { getElementById: get, createElement: element, addEventListener() {} },
    navigator: { clipboard: { writeText: copy } },
    fetch(url, options) {
      requests.push({ url, options });
      return load();
    },
  });
  get('rag-question').value = question;
  get('rag-subject').value = 'Computer Networks';
  vm.runInContext(app + '\ninitTextbookAI();', sandbox);
  const event = { preventDefault() {} };
  return { get, requests, submit: () => get('rag-form').listeners.submit(event) };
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
  const fragment = { nodeType: 11, querySelectorAll(tag) { return tag === 'table' ? [renderedTable] : [codeBlock]; } };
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

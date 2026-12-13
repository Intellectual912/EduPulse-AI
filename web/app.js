/**
 * EduPulse AI ? Interactive Web Application Logic
 * Clean ES6+ ? Real-time Data Visualization ? Socratic Coach Preview
 */

const API_BASE = window.location.origin;
const CN_EXPIRED_MESSAGE = 'This diagnostic session expired or is unavailable. Start a new session to continue. Previous progress cannot be restored.';

// State management
const state = {
  activeTab: 'overview',
  studentsPage: 1,
  studentsLimit: 25,
  filters: {
    search: '',
    module: 'all',
    presentation: 'all',
    risk: 'all',
    sortBy: 'id_student',
    sortDir: 'asc'
  },
  simDebounceTimer: null,
  searchDebounceTimer: null
};

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initOverview();
  initStudentsCohort();
  initSimulator();
  initCutoffs();
  initFeatures();
  initModelEvaluation();
  initTextbookAI();
  initKnowledgeTracing();
  initModal();
});

/* ==========================================================================
   Navigation & Tabs
   ========================================================================== */
function initNavigation() {
  const menuToggle = document.getElementById('nav-toggle');
  const closeMenu = () => menuToggle?.setAttribute('aria-expanded', 'false');

  menuToggle?.addEventListener('click', () => {
    const expanded = menuToggle.getAttribute('aria-expanded') === 'true';
    menuToggle.setAttribute('aria-expanded', String(!expanded));
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menuToggle?.getAttribute('aria-expanded') === 'true') {
      closeMenu();
      menuToggle.focus();
    }
  });

  const tabs = document.querySelectorAll('.nav-tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetTab = tab.getAttribute('data-tab');
      const menuWasOpen = menuToggle?.getAttribute('aria-expanded') === 'true';
      switchTab(targetTab);
      closeMenu();
      if (menuWasOpen) {
        const panel = document.getElementById(`panel-${targetTab}`);
        panel?.setAttribute('tabindex', '-1');
        panel?.focus();
      }
    });
  });

  // Global search enter key
  const globalSearch = document.getElementById('global-student-search');
  if (globalSearch) {
    globalSearch.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const query = globalSearch.value.trim();
        if (query) {
          switchTab('students');
          closeMenu();
          const studentFilterInput = document.getElementById('filter-search-id');
          if (studentFilterInput) {
            studentFilterInput.value = query;
            clearTimeout(state.searchDebounceTimer);
            state.filters.search = query;
            state.studentsPage = 1;
            loadStudents();
          }
        }
      }
    });
  }
}

function switchTab(tabId) {
  state.activeTab = tabId;
  document.getElementById('main-content-view')?.classList.toggle('textbook-view', tabId === 'textbook');

  // Update tabs active state
  document.querySelectorAll('.nav-tab').forEach(t => {
    const active = t.getAttribute('data-tab') === tabId;
    t.classList.toggle('active', active);
    if (active) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
  });

  // Update panels
  document.querySelectorAll('.tab-panel').forEach(p => {
    p.classList.toggle('active', p.id === `panel-${tabId}`);
  });

}

/* ==========================================================================
   Tab 1: Overview & Analytics
   ========================================================================== */
function safeText(value) {
  return String(value ?? 'Unavailable').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function displayNumber(value, digits = 0) {
  return Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: digits }) : 'Unavailable';
}

async function initOverview() {
  const status = document.getElementById('overview-status');
  const content = document.getElementById('overview-results');
  const retry = document.getElementById('overview-retry');
  retry.onclick = initOverview;
  retry.hidden = true;
  content.hidden = true;
  status.textContent = 'Loading cohort statistics…';
  try {
    const res = await fetch(API_BASE + '/api/overview');
    if (!res.ok) throw new Error();
    const data = await res.json();
    if (!data.total_enrolments) {
      status.textContent = 'No historical enrolments are available.';
      retry.hidden = false;
      return;
    }
    renderOverviewKPIs(data);
    renderComparativeGrid(data.comparative, data.comparative_denominators);
    renderCharts(data);
    content.hidden = false;
    status.textContent = '';
  } catch {
    status.textContent = 'Cohort statistics are unavailable. Try again.';
    retry.hidden = false;
  }
}

function renderOverviewKPIs(data) {
  const set = (id, value) => { document.getElementById(id).textContent = value; };
  set('val-total-enrolments', displayNumber(data.total_enrolments));
  set('val-unique-learners', displayNumber(data.unique_learners));
  set('val-at-risk-rate', displayNumber(data.at_risk_prevalence, 2) + '%');
  set('val-at-risk-count', displayNumber(data.at_risk_count) + ' of ' + displayNumber(data.total_enrolments) + ' enrolments');
}

function metricBar(value, max) {
  return Number.isFinite(value) && max > 0
    ? '<progress class="research-bar" aria-hidden="true" value="' + value + '" max="' + max + '"></progress>'
    : '';
}

function renderComparativeGrid(comp = {}, denominators = {}) {
  const metrics = [
    ['vle_clicks_total', 'Mean recorded VLE clicks', ' clicks'],
    ['vle_active_days', 'Mean recorded VLE days', ' days'],
    ['mean_score', 'Mean recorded coursework score', ' / 100', 100],
    ['submission_rate', 'Mean submission rate', '%', 100],
    ['days_since_activity', 'Mean days since last VLE record', ' days'],
    ['late_submission_rate', 'Mean late submission rate', '%', 100]
  ];
  document.getElementById('comparative-metrics-grid').innerHTML = metrics.map(([key, label, unit, fixedMax]) => {
    const vals = comp[key] || {};
    const max = fixedMax || Math.max(1, ...Object.values(vals).filter(Number.isFinite).map(Math.ceil));
    const lines = [['safe', 'Pass / Distinction'], ['risk', 'Fail / Withdrawn']].map(([group, title]) => {
      const value = vals[group];
      return '<div class="research-metric-row"><span>' + title + '</span><strong>' +
        (Number.isFinite(value) ? displayNumber(value, 1) + unit : 'Unavailable') +
        '</strong><small>n = ' + displayNumber(denominators[key]?.[group]) + '</small>' + metricBar(value, max) + '</div>';
    }).join('');
    return '<section class="research-metric"><h3>' + label + '</h3>' + lines +
      '<small class="research-scale">Scale: 0–' + displayNumber(max) + unit + '</small></section>';
  }).join('');
}

function renderRateTable(id, rows) {
  document.getElementById(id).innerHTML = rows.length ? rows.map(({ label, numerator, total, rate }) =>
    '<tr><th scope="row">' + safeText(label) + '</th><td>' + displayNumber(numerator) +
    ' / ' + displayNumber(total) + '</td><td><div class="research-rate">' +
    (Number.isFinite(rate) ? displayNumber(rate, 1) + '%' : 'Unavailable') +
    metricBar(rate, 100) + '</div></td></tr>'
  ).join('') : '<tr><td colspan="3">No data available.</td></tr>';
}

function renderCharts(data) {
  renderRateTable('chart-outcomes', ['Pass', 'Distinction', 'Fail', 'Withdrawn'].map(label => {
    const count = data.outcomes[label] ?? 0;
    return { label, numerator: count, total: data.total_enrolments, rate: 100 * count / data.total_enrolments };
  }));
  renderRateTable('chart-modules', data.module_stats.map(row => ({
    label: row.module, numerator: row.at_risk, total: row.total, rate: row.risk_rate
  })));
  renderRateTable('chart-education', data.demographics.education.map(row => ({
    label: row.category, numerator: row.at_risk, total: row.total, rate: row.risk_rate
  })));
}

/* ==========================================================================
   Tab 2: Student Risk Cohort
   ========================================================================== */
function initStudentsCohort() {
  const searchInput = document.getElementById('filter-search-id');
  const moduleSelect = document.getElementById('filter-module');
  const presSelect = document.getElementById('filter-presentation');
  const riskSelect = document.getElementById('filter-risk');
  const sortSelect = document.getElementById('filter-sort');
  const sortDirection = document.getElementById('filter-sort-direction');
  const applyBtn = document.getElementById('btn-apply-filters');
  const resetBtn = document.getElementById('btn-reset-filters');
  const prevBtn = document.getElementById('btn-prev-page');
  const nextBtn = document.getElementById('btn-next-page');

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      clearTimeout(state.searchDebounceTimer);
      cohortRequest?.abort();
      setCohortPending();
      state.searchDebounceTimer = setTimeout(() => {
        state.filters.search = e.target.value.trim();
        state.studentsPage = 1;
        loadStudents();
      }, 350);
    });
  }

  if (applyBtn) {
    applyBtn.addEventListener('click', () => {
      clearTimeout(state.searchDebounceTimer);
      state.filters.search = searchInput.value.trim();
      state.filters.module = moduleSelect.value;
      state.filters.presentation = presSelect.value;
      state.filters.risk = riskSelect.value;
      state.filters.sortBy = sortSelect.value;
      state.filters.sortDir = sortDirection.value;
      state.studentsPage = 1;
      loadStudents();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      clearTimeout(state.searchDebounceTimer);
      searchInput.value = '';
      moduleSelect.value = 'all';
      presSelect.value = 'all';
      riskSelect.value = 'all';
      sortSelect.value = 'id_student';
      sortDirection.value = 'asc';
      state.filters = {
        search: '',
        module: 'all',
        presentation: 'all',
        risk: 'all',
        sortBy: 'id_student',
        sortDir: 'asc'
      };
      state.studentsPage = 1;
      loadStudents();
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      if (state.studentsPage > 1) {
        state.studentsPage--;
        loadStudents();
      }
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      state.studentsPage++;
      loadStudents();
    });
  }

  // Initial load
  loadStudents();
}

let cohortRequest;

function setCohortPending() {
  document.getElementById('pagination-info-text').textContent = 'Loading enrolments…';
  document.getElementById('page-indicator').textContent = '';
  document.getElementById('students-table-body').innerHTML = '<tr><td colspan="11">Loading enrolments…</td></tr>';
  document.getElementById('btn-prev-page').disabled = true;
  document.getElementById('btn-next-page').disabled = true;
  document.getElementById('btn-retry-cohort').hidden = true;
}

async function loadStudents() {
  cohortRequest?.abort();
  cohortRequest = new AbortController();
  const { signal } = cohortRequest;
  const tbody = document.getElementById('students-table-body');
  const pageIndicator = document.getElementById('page-indicator');
  const paginationInfo = document.getElementById('pagination-info-text');
  const prevBtn = document.getElementById('btn-prev-page');
  const nextBtn = document.getElementById('btn-next-page');

  const retry = document.getElementById('btn-retry-cohort');
  retry.onclick = loadStudents;
  setCohortPending();

  try {
    const params = new URLSearchParams({
      page: state.studentsPage,
      limit: state.studentsLimit,
      module: state.filters.module,
      presentation: state.filters.presentation,
      risk: state.filters.risk,
      sort_by: state.filters.sortBy,
      sort_dir: state.filters.sortDir
    });

    if (state.filters.search) {
      params.append('search', state.filters.search);
    }

    const res = await fetch(`${API_BASE}/api/students?${params.toString()}`, { signal });
    if (!res.ok) throw new Error(res.status === 503
      ? 'Individual enrolment data is disabled or unavailable on this instance.'
      : 'Error loading student data. Please try again.');
    const data = await res.json();
    if (signal.aborted) return;
    state.studentsPage = data.page;

    renderStudentsTable(data.students);

    // Update pagination
    if (pageIndicator) pageIndicator.textContent = data.total ? `Page ${data.page} of ${data.total_pages}` : '';
    if (paginationInfo) {
      const start = (data.page - 1) * data.limit + 1;
      const end = Math.min(data.page * data.limit, data.total);
      paginationInfo.textContent = data.total
        ? `Showing ${start.toLocaleString()}–${end.toLocaleString()} of ${data.total.toLocaleString()} enrolments`
        : 'No enrolments match these filters.';
    }

    if (prevBtn) prevBtn.disabled = (data.page <= 1);
    if (nextBtn) nextBtn.disabled = (data.page >= data.total_pages);
  } catch (err) {
    if (signal.aborted) return;
    paginationInfo.textContent = err.message;
    retry.hidden = false;
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="11" class="loading-cell" role="status"></td></tr>';
      tbody.rows[0].cells[0].textContent = err.message;
    }
  }
}

function assessmentScoreLabel(record) {
  if (Number.isFinite(record.mean_score)) return displayNumber(record.mean_score, 1) + ' / 100';
  if (record.n_assessments_due === 0) return 'None due';
  if (record.n_assessments_submitted === 0) return 'No qualifying submission';
  return 'No recorded score';
}

function renderStudentsTable(students) {
  const tbody = document.getElementById('students-table-body');
  if (!tbody) return;

  if (!students || students.length === 0) {
    tbody.innerHTML = `<tr><td colspan="11" class="loading-cell">No matching student records found.</td></tr>`;
    return;
  }

  tbody.innerHTML = students.map((s, index) => {
    const isRisk = s.target_at_risk === 1;
    const scoreStr = assessmentScoreLabel(s);
    const inactiveStr = s.vle_days_since_last_activity == null ? 'No VLE record' : displayNumber(s.vle_days_since_last_activity) + ' days';
    const riskPill = `<span class="risk-pill ${isRisk ? 'at-risk' : 'safe'}">${safeText(s.final_result)}</span>`;

    return `
      <tr>
        <td>
          <button type="button" class="student-id-link" data-enrolment-index="${index}">#${safeText(s.id_student)}</button>
        </td>
        <td><strong>${safeText(s.code_module)}</strong></td>
        <td>${safeText(s.code_presentation)}</td>
        <td>${safeText(s.highest_education)}</td>
        <td>${scoreStr}</td>
        <td><strong>${displayNumber(s.vle_clicks_total)}</strong></td>
        <td>${displayNumber(s.vle_active_days)}</td>
        <td>${inactiveStr}</td>
        <td>${displayNumber(s.n_late_submissions)}</td>
        <td>${riskPill}</td>
        <td>
          <button class="btn btn-outline btn-sm inspect-btn" data-enrolment-index="${index}">
            Open enrolment
          </button>
        </td>
      </tr>
    `;
  }).join('');

  // Attach click handlers to open drawer
  tbody.querySelectorAll('.student-id-link, .inspect-btn').forEach(el => {
    const enrolment = students[el.dataset.enrolmentIndex];
    el.addEventListener('click', () => openStudentModal(enrolment, el));
  });
}

/* ==========================================================================
   Tab 3: What-If Risk Simulator
   ========================================================================== */
const simulatorFields = {
  'sim-clicks': 'vle_clicks_total',
  'sim-active-days': 'vle_active_days',
  'sim-days-inactive': 'vle_days_since_last_activity',
  'sim-score': 'mean_score',
  'sim-submission-rate': 'assessment_submission_rate',
  'sim-late-rate': 'late_submission_rate',
  'sim-prev-attempts': 'num_of_prev_attempts'
};
let simulationRequest;

function initSimulator() {
  const form = document.getElementById('sim-controls');
  form.addEventListener('input', debouncedRunSimulation);
  form.addEventListener('reset', () => queueMicrotask(debouncedRunSimulation));
  document.getElementById('sim-retry').addEventListener('click', runSimulation);
  document.getElementById('sim-open-learning').addEventListener('click', openLearningSupport);
  const copy = document.getElementById('btn-copy-sim-prompt');
  copy.addEventListener('click', async () => {
    const status = document.getElementById('sim-copy-status');
    try {
      await navigator.clipboard.writeText(document.getElementById('sim-coach-prompt').textContent);
      status.textContent = 'Draft copied.';
    } catch {
      status.textContent = 'Clipboard unavailable. Select the draft to copy it manually.';
    }
  });
  runSimulation();
}

function readSimulation() {
  const get = id => document.getElementById(id);
  const missingAssessments = get('sim-assessment-missing').checked;
  const noSubmissions = Number(get('sim-submission-rate').value) === 0;
  const unavailable = {
    'sim-days-inactive': Number(get('sim-active-days').value) === 0,
    'sim-submission-rate': missingAssessments,
    'sim-score': missingAssessments || noSubmissions || get('sim-score-missing').checked,
    'sim-late-rate': missingAssessments || noSubmissions || get('sim-late-missing').checked
  };
  return Object.fromEntries(Object.entries(simulatorFields).map(([id, name]) => {
    const input = get(id);
    input.disabled = !!unavailable[id];
    const value = input.disabled ? null : Number(input.value);
    const percent = id === 'sim-submission-rate' || id === 'sim-late-rate';
    get('val-' + id).textContent = value == null ? 'Unavailable'
      : percent ? Math.round(value * 100) + '%' : displayNumber(value);
    return [name, value];
  }));
}

function simulationPending(message) {
  document.getElementById('sim-results').hidden = true;
  document.getElementById('sim-status').textContent = message;
  document.getElementById('sim-copy-status').textContent = '';
  document.getElementById('sim-retry').hidden = true;
}

function debouncedRunSimulation() {
  simulationRequest?.abort();
  clearTimeout(state.simDebounceTimer);
  readSimulation();
  simulationPending('Updating scenario…');
  state.simDebounceTimer = setTimeout(runSimulation, 200);
}

async function runSimulation() {
  simulationRequest?.abort();
  simulationRequest = new AbortController();
  const {signal} = simulationRequest;
  const inputs = readSimulation();
  simulationPending('Calculating scenario…');
  try {
    const res = await fetch(API_BASE + '/api/simulate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(inputs), signal
    });
    const data = await res.json();
    if (signal.aborted) return;
    if (!res.ok) {
      throw new Error(res.status === 422
        ? (typeof data.detail === 'string' ? data.detail : 'Review the scenario inputs and their ranges.')
        : 'The scenario could not be calculated.');
    }
    renderSimulationResults(data);
    document.getElementById('sim-results').hidden = false;
    document.getElementById('sim-status').textContent = '';
  } catch (error) {
    if (signal.aborted) return;
    document.getElementById('sim-status').textContent = error instanceof TypeError || error instanceof SyntaxError
      ? 'The scenario service is unavailable. Try again.' : error.message;
    document.getElementById('sim-retry').hidden = false;
  }
}

function renderSimulationResults(data) {
  document.getElementById('sim-risk-percent').textContent = data.risk_probability.toFixed(1) + ' / 100';
  const bands = {emerald: 'Low score band', blue: 'Moderate score band', amber: 'Elevated score band', red: 'Highest score band'};
  document.getElementById('sim-tier-badge').textContent = bands[data.badge_color] || 'Illustrative rule band';
  const excluded = data.contributions.filter(row => row.value == null).length;
  const coverage = document.getElementById('sim-input-coverage');
  coverage.hidden = excluded === 0;
  coverage.textContent = excluded ? `Partial scenario · ${excluded} of ${data.contributions.length} inputs unavailable. Compare scores only with similar input coverage.` : '';
  document.getElementById('sim-advice-content').textContent = data.advisory_recommendation;
  document.getElementById('sim-coach-prompt').textContent = data.outreach_draft;
  const signed = value => (value > 0 ? '+' : '') + Number(value.toFixed(5)).toString();
  document.getElementById('sim-scale-description').textContent =
    'Base log-odds ' + signed(data.baseline_log_odds) + ' · Scenario log-odds ' + signed(data.total_log_odds) +
    '. Each rule shifts this intermediate score up or down. Unavailable inputs contribute no adjustment.';
  document.getElementById('sim-factors-list').innerHTML = data.contributions.map(row =>
    '<tr><th scope="row">' + safeText(row.label) + '</th><td>' +
    (row.value == null ? 'Unavailable' : displayNumber(row.value * row.display_scale, 2) + ' ' + safeText(row.unit)) +
    '</td><td>' + (row.log_odds_contribution == null ? 'Excluded' : signed(row.log_odds_contribution)) + '</td></tr>'
  ).join('');
}

/* ==========================================================================
   Research views
   ========================================================================== */
const researchElement = id => document.getElementById(id);
const researchPercent = (value, digits = 2) => Number.isFinite(value) ? value.toFixed(digits) + '%' : 'Unavailable';
const researchCount = value => displayNumber(value);

async function loadResearchView({ path, status, content, retry, loading, missing, failure, render, reset }) {
  const message = researchElement(status);
  const body = researchElement(content);
  const button = researchElement(retry);
  if (!message || !body || !button) return;
  message.textContent = loading;
  body.hidden = true;
  button.hidden = true;
  button.onclick = () => loadResearchView({ path, status, content, retry, loading, missing, failure, render, reset });
  try {
    const response = await fetch(API_BASE + path);
    if (!response.ok) throw new Error();
    const summary = render(await response.json());
    if (summary === false) {
      message.textContent = missing;
      button.hidden = false;
      reset?.(missing);
      return;
    }
    message.textContent = summary || '';
    body.hidden = false;
  } catch {
    message.textContent = failure;
    reset?.(failure);
    button.hidden = false;
  }
}

function initCutoffs() {
  return loadResearchView({
    path: '/api/cutoff-diagnostics', status: 'cutoff-status', content: 'cutoff-content', retry: 'cutoff-retry',
    loading: 'Loading cutoff diagnostics…', missing: 'Corrected V2 diagnostics are unavailable.',
    failure: 'Cutoff diagnostics could not be loaded.', render: renderCutoffDiagnostics,
  });
}

function researchRow(label, cells) {
  return '<tr><th scope="row">' + safeText(label) + '</th>' +
    cells.map(value => '<td>' + safeText(value) + '</td>').join('') + '</tr>';
}

function renderCutoffDiagnostics(data) {
  const rows = data.corrected?.table;
  if (data.corrected?.version !== 2 || !rows?.length) return false;
  const selected = rows.find(row => row.cutoff_day === data.analysis?.selected_cutoff);
  const previous = selected && rows.filter(row => row.cutoff_day < selected.cutoff_day).at(-1);
  const daysLeft = row => row.scheduled_days_remaining_median == null ? 'Unavailable' :
    displayNumber(row.scheduled_days_remaining_median, 1) + ' days (' +
    researchCount(row.scheduled_days_remaining_min) + '–' + researchCount(row.scheduled_days_remaining_max) + ')';
  const ratio = (count, total) => researchCount(count) + ' / ' + researchCount(total);
  researchElement('cutoff-highlights').innerHTML = selected ? [
    ['Day ' + selected.cutoff_day + ' eligible enrolments', researchCount(selected.eligible_enrolments)],
    ['Eligible with recorded grade', researchPercent(selected.pct_eligible_with_recorded_grade)],
    ['Full-log VLE clicks', researchPercent(selected.pct_full_log_clicks_through_cutoff)],
    ['Median and range scheduled days left', daysLeft(selected)],
  ].map(([label, value]) => '<div><dt>' + safeText(label) + '</dt><dd>' + safeText(value) + '</dd></div>').join('') : '';
  function coverage(value, count, total) {
    return '<td><div class="research-rate"><strong>' + researchPercent(value) + '</strong><small>' +
      safeText(ratio(count, total)) + '</small>' + metricBar(value, 100) + '</div></td>';
  }
  researchElement('cutoff-table-body').innerHTML = rows.map(row =>
    '<tr' + (row === selected ? ' class="research-selected"' : '') + '><th scope="row">Day ' +
    safeText(row.cutoff_day) + (row === selected ? '<small>Selected cutoff</small>' : '') + '</th><td>' +
    researchCount(row.eligible_enrolments) + '</td>' +
    coverage(row.pct_eligible_with_recorded_grade, row.eligible_with_recorded_grade, row.eligible_enrolments) +
    coverage(row.pct_full_log_clicks_through_cutoff, row.vle_clicks_through_cutoff, row.vle_clicks_full_log) +
    '<td>' + safeText(daysLeft(row)) + '</td></tr>').join('');
  const gradeDelta = selected?.pct_eligible_with_recorded_grade - previous?.pct_eligible_with_recorded_grade;
  const vleDelta = selected?.pct_full_log_clicks_through_cutoff - previous?.pct_full_log_clicks_through_cutoff;
  researchElement('cutoff-change').textContent = Number.isFinite(gradeDelta) && Number.isFinite(vleDelta)
    ? 'From day ' + previous.cutoff_day + ' to day ' + selected.cutoff_day +
      ', grade coverage changed by ' + gradeDelta.toFixed(2) + ' percentage points and cumulative VLE coverage by ' +
      vleDelta.toFixed(2) + ' percentage points.' : '';
  researchElement('cutoff-detail-rows').innerHTML = rows.map(row => researchRow(row.cutoff_day, [
    row.original_enrolments, row.withdrawal_exclusions, row.late_registration_exclusions,
    row.overlapping_exclusions, row.excluded_enrolments,
  ].map(researchCount).concat([
    ratio(row.qualifying_recorded_grades, row.eligible_enrolments),
    Number.isFinite(row.mean_recorded_grades_per_eligible) ? row.mean_recorded_grades_per_eligible.toFixed(3) : 'Unavailable',
    ratio(row.presentations_with_due_assessment, row.presentations_total),
  ]))).join('');
  researchElement('cutoff-log-range').textContent = selected
    ? 'The fixed VLE log spans course-relative days ' + selected.vle_first_logged_day + ' to ' + selected.vle_last_logged_day + '.' : '';
  researchElement('cutoff-v1-method').textContent = data.table?.length
    ? 'Historical grade coverage used the original enrolment population. Its click denominator combined overlapping windows. Use the five-window comparison above for current interpretation.'
    : 'Historical V1 data are unavailable.';
  researchElement('cutoff-v1-rows').innerHTML = (data.table || []).map(row =>
    researchRow(row.cutoff_day, [researchPercent(row.pct_enrolments_with_ge1_graded, 1)])).join('');
}

const featureFamilyLabels = {
  static: 'Enrolment attributes',
  registration: 'Registration & course timing',
  assessment: 'Windowed assessment',
  vle: 'VLE engagement',
};

function initFeatures() {
  return loadResearchView({
    path: '/api/features', status: 'features-status', content: 'feature-content', retry: 'features-retry',
    loading: 'Loading the feature manifest…', missing: 'The predictor manifest is missing or empty.',
    failure: 'The feature manifest could not be loaded.', render: renderFeatureDictionary,
  });
}

function renderFeatureDictionary(data) {
  if (!data.feature_columns?.length) return false;
  const familyByFeature = new Map();
  const filter = researchElement('filter-feature-family');
  const shortcuts = researchElement('feature-family-shortcuts');
  shortcuts.replaceChildren();
  const familyButtons = [];
  filter.innerHTML = '<option value="">All families</option>' + Object.entries(data.feature_groups || {}).map(([family, columns]) => {
    for (const column of columns) familyByFeature.set(column, family);
    const button = document.createElement('button');
    button.className = 'btn btn-outline';
    button.type = 'button';
    button.textContent = (featureFamilyLabels[family] || family) + ' · ' + columns.length;
    button.addEventListener('click', () => {
      filter.value = filter.value === family ? '' : family;
      update();
    });
    familyButtons.push([family, button]);
    shortcuts.append(button);
    return '<option value="' + safeText(family) + '">' + safeText(featureFamilyLabels[family] || family) +
      ' (' + columns.length + ')</option>';
  }).join('');
  const features = data.feature_columns.map((name, index) => {
    const family = familyByFeature.get(name);
    return {name, index: index + 1, family, label: featureFamilyLabels[family] || 'Uncategorised',
      description: data.feature_descriptions?.[name] || 'Description unavailable.'};
  });
  researchElement('feature-shape').textContent = researchCount(data.columns) + ' processed columns · ' +
    features.length + ' ordered predictors';
  researchElement('feature-roles').innerHTML = [
    ['Row identity', data.id_columns], ['Metadata only', data.metadata_columns], ['Outcomes and target', data.target_columns],
    ['Other excluded fields', Object.keys(data.forbidden_predictors || {}).filter(name =>
      ![...(data.target_columns || []), ...(data.id_columns || [])].includes(name))],
  ].filter(([, names]) => names?.length).map(([label, names]) => '<dt>' + label + '</dt><dd>' +
    names.map(name => '<code>' + safeText(name) + '</code>').join(', ') + '</dd>').join('');
  renderFeatureArchitecture(data.research_architecture);
  const search = researchElement('search-features-input');
  function update(event) {
    const query = (event?.type === 'input' ? event.target.value : search.value || '').trim().toLowerCase();
    for (const [family, button] of familyButtons) button.setAttribute('aria-pressed', String(filter.value === family));
    renderFeaturesList(features.filter(feature =>
      (!filter.value || filter.value === feature.family) &&
      [feature.name, feature.label, feature.description].some(value => value.toLowerCase().includes(query))
    ), features.length);
  }
  search.oninput = update;
  filter.onchange = update;
  update();
}

function renderFeatureArchitecture(metadata) {
  const node = researchElement('feature-architecture');
  if (!metadata?.tabular?.length || !metadata.sequential) {
    node.textContent = 'Saved model architecture metadata is unavailable.';
    return;
  }
  const rows = metadata.tabular.map(model => researchRow(model.artifact, [model.raw, model.numeric, model.categorical, model.transformed]));
  const seq = metadata.sequential;
  node.innerHTML = researchDataTable('Verified tabular model inputs', ['Saved artifact', 'Raw', 'Numeric', 'Categorical', 'Transformed'], rows.join('')) +
    '<p>Numeric fields use fitted median imputation. Categorical fields use fitted most-frequent imputation and one-hot encoding.</p>' +
    '<h4>Weekly LSTM · ' + safeText(seq.steps) + ' steps × ' + safeText(seq.inputs) + ' inputs</h4><p><code>' +
    safeText(seq.artifact) + '</code> uses ' + safeText(seq.numeric_features.length) + ' numeric inputs and ' +
    safeText(seq.score_missing_indicators) + ' missing-score indicators at each step. Missing weekly scores are stored as zero with a separate mask. The seven nonnegative count inputs use log1p. The ten numeric inputs then use saved training means and standard deviations before the mask is appended.</p>' +
    '<p><strong>Numeric inputs in order</strong> ' + seq.numeric_features.map(name => '<code>' + safeText(name) + '</code>').join(', ') + '</p>';
}

function renderFeaturesList(features, total) {
  const container = researchElement('features-list-container');
  researchElement('features-counter-badge').textContent = features.length
    ? features.length + ' of ' + total + ' predictors' : 'No predictors match these filters.';
  container.replaceChildren(...features.map(feature => {
    const item = document.createElement('li');
    item.value = feature.index;
    const header = document.createElement('div');
    header.className = 'feature-item-header';
    const name = document.createElement('code');
    name.textContent = feature.name;
    const label = document.createElement('span');
    label.className = 'feature-badge';
    label.textContent = feature.label;
    const description = document.createElement('p');
    description.textContent = feature.description;
    header.append(name, label);
    item.append(header, description);
    return item;
  }));
}

function researchDataTable(label, headings, rows) {
  return '<div class="table-responsive" tabindex="0" role="region" aria-label="' + safeText(label) +
    '"><table class="data-table research-table"><thead><tr>' +
    headings.map(text => '<th scope="col">' + safeText(text) + '</th>').join('') +
    '</tr></thead><tbody>' + rows + '</tbody></table></div>';
}

function initModelEvaluation() {
  return loadResearchView({
    path: '/api/model-evaluation', status: 'model-evaluation-summary', content: 'evaluation-content', retry: 'evaluation-retry',
    loading: 'Loading saved evaluation reports…', missing: 'No saved held-out evaluations are available.',
    failure: 'Saved model evaluation reports could not be loaded.', render: renderModelEvaluation,
    reset: () => { researchElement('audit-design').textContent = 'Cohort and split evidence is unavailable.'; },
  });
}

function renderStudyDesign(design) {
  const target = researchElement('audit-design');
  if (!design) {
    target.textContent = 'Aggregate cohort and split metadata is unavailable.';
    return;
  }
  const rows = [
    ['Serving XGBoost training', design.serving_training],
    ['Comparison XGBoost and LSTM training', design.comparison_training],
    ['Comparison XGBoost and LSTM validation', design.validation],
  ].map(([label, split]) => researchRow(label, [
    split.presentations.join(', '), researchCount(split.enrolments), researchCount(split.test_id_overlap),
  ])).join('') + researchRow('Held-out test', [design.test.presentation, researchCount(design.test.enrolments), 'Reference set']);
  target.innerHTML = '<p><strong>' + researchCount(design.original_enrolments) + ' original enrolments → ' +
    researchCount(design.retained_enrolments) + ' retained at day 28</strong>. Withdrawal on or before day 28 excluded ' +
    researchCount(design.withdrawal_exclusions) + ' enrolments. Late registration excluded ' +
    researchCount(design.late_registration_exclusions) + ', with ' + researchCount(design.overlapping_exclusions) + ' overlapping exclusions.</p>' +
    researchDataTable('Chronological enrolment splits', ['Partition', 'Presentations', 'Enrolments', 'Shared student IDs with test'], rows) +
    '<p class="research-note">The holdout contains ' + researchCount(design.test.unique_students) +
    ' distinct student IDs. Some also appear in earlier partitions, limiting generalization claims about unseen learners.</p>';
}

const evaluationMetrics = [
  ['accuracy', 'Accuracy'], ['balanced_accuracy', 'Balanced accuracy'], ['precision', 'Precision'], ['recall', 'Recall'],
  ['f1', 'F1'], ['roc_auc', 'ROC-AUC'], ['average_precision', 'Average precision'],
];

function evaluationTable(label, evaluations) {
  return researchDataTable(label, ['Model and artifact', 'Threshold', ...evaluationMetrics.map(([, name]) => name)],
    evaluations.map(item => {
      const values = [researchPercent(item.threshold * 100, 0) + ' · ' + item.threshold_basis,
        ...evaluationMetrics.map(([key]) => Number.isFinite(item[key]) ? item[key].toFixed(4) : 'Unavailable')];
      return '<tr><th scope="row">' + safeText(item.model) + '<code>' + safeText(item.model_artifact) +
        '</code><small>' + safeText(item.report) + '</small></th>' +
        values.map(value => '<td>' + safeText(value) + '</td>').join('') + '</tr>';
    }).join(''));
}

function renderModelEvaluation(data) {
  renderStudyDesign(data.study_design);
  if (data.figure_07_samples) {
    const counts = data.figure_07_samples;
    researchElement('audit-figure-samples').textContent = 'Sample sizes (Pass / Distinction, then Fail / Withdrawn): VLE clicks ' +
      counts.vle_clicks_total.map(researchCount).join(' and ') + ', active days ' + counts.vle_active_days.map(researchCount).join(' and ') +
      ', recorded score ' + counts.mean_score.map(researchCount).join(' and ') + '.';
  }
  const items = data.evaluations;
  if (!items?.length) return false;
  researchElement('model-evaluation-table').innerHTML = evaluationTable('Held-out evaluation metrics', items);
  researchElement('audit-validation').innerHTML = data.validation_evaluations?.length
    ? evaluationTable('Validation metrics', data.validation_evaluations) : 'Saved validation metrics are unavailable.';
  researchElement('audit-validation-summary').textContent = data.threshold_selection_presentation +
    ' · ' + researchCount(data.validation_enrolments) + ' enrolments. The validation partition informed model and threshold selection.';
  researchElement('audit-confusion').innerHTML = researchDataTable('Confusion counts per evaluation threshold',
    ['Model and threshold', 'True negatives', 'False positives', 'False negatives', 'True positives'],
    items.map(item => researchRow(item.model + ' · ' + researchPercent(item.threshold * 100, 0),
      item.confusion_matrix.flat().map(researchCount))).join(''));
  const prior = data.study_design?.majority_reference;
  const baseline = prior ? 'The training-majority reference predicts Pass or Distinction for every enrolment. It is correct for ' +
    researchCount(prior.correct) + ' of ' + researchCount(data.test_enrolments) + ' (' + researchPercent(prior.accuracy * 100) +
    ' accuracy, ' + researchPercent(prior.balanced_accuracy * 100) + ' balanced accuracy, zero recall for Fail or Withdrawn). ' : '';
  const xgb = items.find(item => item.model === 'Serving XGBoost');
  const lstm = items.find(item => item.model === 'Weekly LSTM' && item.threshold_basis === 'Reference');
  const tradeoff = xgb && lstm ? 'At the reference thresholds, serving XGBoost has higher ROC-AUC (' + xgb.roc_auc.toFixed(4) +
    ' versus ' + lstm.roc_auc.toFixed(4) + '), while Weekly LSTM has higher recall (' + lstm.recall.toFixed(4) +
    ' versus ' + xgb.recall.toFixed(4) + ').' : '';
  researchElement('audit-threshold-comparison').textContent = baseline + tradeoff;
  return data.dataset + ' ' + data.test_presentation + ' holdout · ' + researchCount(data.test_enrolments) +
    ' enrolments · Positive class ' + data.positive_class + '.';
}
/* ==========================================================================
   Student Detail Modal / Drawer
   ========================================================================== */
function initModal() {
  const backdrop = document.getElementById('student-modal-backdrop');
  const closeBtn = document.getElementById('btn-close-modal');

  if (closeBtn) {
    closeBtn.addEventListener('click', () => closeModal());
  }

  if (backdrop) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (!backdrop?.classList.contains('open')) return;
    if (e.key === 'Escape') closeModal();
    if (e.key !== 'Tab') return;
    const controls = [...backdrop.querySelectorAll('button:not(:disabled), summary, a[href]')]
      .filter(control => control.getClientRects().length);
    const first = controls[0];
    const last = controls.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  });
}

let activeStudentRequest;
let drawerTrigger;

function closeModal({ restoreFocus = true } = {}) {
  activeStudentRequest?.abort();
  const backdrop = document.getElementById('student-modal-backdrop');
  if (backdrop) backdrop.classList.remove('open');
  if (restoreFocus && drawerTrigger?.isConnected) drawerTrigger.focus();
  drawerTrigger = null;
}

function renderModelPrediction(data, isLstm = false, bodyEl = document.getElementById('modal-drawer-body')) {
  if (!bodyEl) return;

  const section = document.createElement('section');
  section.id = isLstm ? 'lstm-prediction-section' : 'model-prediction-section';
  section.className = 'drawer-model-card';
  const title = document.createElement('h3');
  title.className = 'drawer-section-title';
  title.textContent = isLstm ? 'Weekly LSTM prediction' : 'Serving tabular XGBoost prediction';
  section.append(title);
  if (data.model_artifact) {
    const artifact = document.createElement('code');
    artifact.textContent = data.model_artifact;
    section.append(artifact);
  }

  const result = document.createElement('p');
  result.className = 'drawer-model-score';
  result.textContent = `Model risk score ${Number(data.risk_probability).toFixed(1)}% · ${data.risk_tier}`;
  section.append(result);

  const boundaries = data.risk_tier_boundaries_percent;
  let criteria;
  if (isLstm && Number.isFinite(data.classification_threshold)) {
    criteria = `At Risk at an unrounded score of ${Math.round(data.classification_threshold * 100)}% or higher.`;
  } else if (!isLstm && boundaries) {
    criteria = `Rounded score tiers · Low <${boundaries.moderate}%, Moderate ${boundaries.moderate}–<${boundaries.elevated}%, Elevated ${boundaries.elevated}–<${boundaries.critical}%, Critical ≥${boundaries.critical}%.`;
  }
  for (const text of [
    isLstm ? 'Four weekly activity steps with 13 inputs per step.' : '63 tabular predictors at the day-28 cutoff.',
    criteria,
    'Scores have no independent probability calibration or validation on VTU students.',
  ]) {
    if (!text) continue;
    const detail = document.createElement('p');
    detail.className = 'drawer-model-note';
    detail.textContent = text;
    section.append(detail);
  }

  // Replace an older prediction if the same modal is reused.
  document.getElementById(section.id)?.remove();
  bodyEl.appendChild(section);
}

function describeLearningSupport(xgb, lstm) {
  if (xgb === 'loading' || lstm === 'loading') return 'Model results are loading. Learning support is available now.';
  if (!xgb || !lstm) {
    if (!xgb && !lstm) return 'Both predictions are unavailable. Review recorded coursework and activity, and ask about barriers before deciding what support may help.';
    const model = xgb ? 'Weekly LSTM' : 'XGBoost';
    return `${model} is unavailable. Use the available result as one signal and review coursework, activity and possible barriers before acting.`;
  }
  if (xgb === 'Moderate Risk') {
    return `XGBoost suggests monitoring, and Weekly LSTM classifies this enrolment as ${lstm}. ${lstm === 'At Risk'
      ? 'Offer a check-in about coursework, study routines or access barriers.' : 'Agree on a routine check-in and review upcoming deadlines.'}`;
  }
  const xgbConcern = xgb === 'Elevated Risk' || xgb === 'Critical Risk';
  const lstmConcern = lstm === 'At Risk';
  if (xgbConcern !== lstmConcern) {
    return 'The models signal different levels of concern under their own criteria. Keep the scores separate. Check recent coursework and activity, and ask about barriers before deciding on support.';
  }
  return xgbConcern
    ? 'Both models flag this enrolment under their own criteria. Consider a timely check-in about coursework, study routines or access barriers.'
    : 'Neither model flags a higher level of concern for this enrolment. Offer routine check-ins and keep learning support available.';
}

function openLearningSupport() {
  closeModal({ restoreFocus: false });
  switchTab('knowledge-tracing');
  document.getElementById('nav-toggle')?.setAttribute('aria-expanded', 'false');
  const resume = document.getElementById('cn-resume-btn');
  (resume && !resume.hidden ? resume : document.getElementById('cn-learning-title'))?.focus();
}

function renderLearningSupport(bodyEl, riskProfile) {
  const card = document.createElement('section');
  card.className = 'drawer-learning-support';
  const heading = document.createElement('h3');
  heading.className = 'drawer-section-title';
  heading.textContent = 'Learning support';
  const interpretation = document.createElement('p');
  interpretation.id = 'drawer-risk-interpretation';
  interpretation.setAttribute('role', 'status');
  interpretation.textContent = describeLearningSupport('loading', 'loading');
  const scope = document.createElement('p');
  scope.textContent = 'These predictions describe an OULAD demonstration enrolment. Computer Networks Knowledge Tracing is a separate VTU learning session. Its recommendations come from answers given in that session.';
  const button = document.createElement('button');
  button.id = 'open-learning-support';
  button.type = 'button';
  button.className = 'btn btn-primary';
  button.textContent = 'Explore learning support';
  button.addEventListener('click', openLearningSupport);
  card.append(heading, interpretation, scope, button);
  if (riskProfile?.recommended_action) {
    const detail = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Faculty note based on day-28 activity';
    const recommendation = document.createElement('p');
    recommendation.textContent = riskProfile.recommended_action;
    detail.append(summary, recommendation);
    if (riskProfile.socratic_coaching_prompt) {
      const draft = document.createElement('blockquote');
      draft.className = 'socratic-prompt';
      draft.textContent = riskProfile.socratic_coaching_prompt;
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'btn btn-outline btn-sm';
      copy.textContent = 'Copy draft outreach';
      copy.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(draft.textContent);
          copy.textContent = 'Draft copied';
        } catch {
          copy.textContent = 'Clipboard unavailable';
        }
      });
      detail.append(draft, copy);
    }
    card.append(detail);
  }
  bodyEl.prepend(card);
  return interpretation;
}

function renderPredictionNotice(slot, model, message) {
  const card = document.createElement('section');
  card.className = 'drawer-model-card';
  const title = document.createElement('h3');
  title.className = 'drawer-section-title';
  title.textContent = model;
  const detail = document.createElement('p');
  detail.textContent = message;
  card.append(title, detail);
  slot.replaceChildren(card);
}

async function loadDrawerPrediction(url, slot, isLstm, signal) {
  const model = isLstm ? 'Weekly LSTM' : 'XGBoost';
  renderPredictionNotice(slot, model, 'Loading prediction…');
  try {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error('Prediction unavailable');
    const data = await response.json();
    if (signal.aborted) return null;
    const tiers = isLstm ? ['At Risk', 'On Track'] : ['Low Risk', 'Moderate Risk', 'Elevated Risk', 'Critical Risk'];
    if (!Number.isFinite(data.risk_probability) || !tiers.includes(data.risk_tier)) throw new Error('Invalid prediction');
    slot.replaceChildren();
    renderModelPrediction(data, isLstm, slot);
    return data.risk_tier;
  } catch {
    if (!signal.aborted) renderPredictionNotice(slot, model, 'Prediction unavailable.');
    return null;
  }
}

async function openStudentModal({ id_student: studentId, code_module, code_presentation }, trigger) {
  activeStudentRequest?.abort();
  activeStudentRequest = new AbortController();
  const { signal } = activeStudentRequest;
  const params = new URLSearchParams({
    module: code_module,
    presentation: code_presentation,
  });
  const enrolmentPath = `${encodeURIComponent(studentId)}?${params}`;
  const backdrop = document.getElementById('student-modal-backdrop');
  const titleEl = document.getElementById('modal-student-name');
  const metaTagsEl = document.getElementById('modal-meta-tags');
  const bodyEl = document.getElementById('modal-drawer-body');

  if (backdrop) backdrop.classList.add('open');
  drawerTrigger = trigger;
  window.requestAnimationFrame?.(() => {
    if (!signal.aborted) document.getElementById('btn-close-modal')?.focus({ preventScroll: true });
  });
  if (titleEl) titleEl.textContent = `Enrolment · learner #${studentId}`;
  if (metaTagsEl) metaTagsEl.innerHTML = '';
  if (!bodyEl) return;
  bodyEl.innerHTML = '<div class="loading-state">Loading enrolment details…</div>';
  bodyEl.scrollTop = 0;

  try {
    const res = await fetch(`${API_BASE}/api/student/${enrolmentPath}`, { signal });
    if (!res.ok) throw new Error('Student profile not found');

    const data = await res.json();
    if (signal.aborted) return;
    renderStudentDetail(data);

    const interpretation = renderLearningSupport(bodyEl, data.risk_profile);
    const predictionGrid = document.createElement('div');
    predictionGrid.className = 'drawer-prediction-grid';
    const xgbSlot = document.createElement('div');
    const lstmSlot = document.createElement('div');
    predictionGrid.append(xgbSlot, lstmSlot);
    bodyEl.prepend(predictionGrid);
    const [xgb, lstm] = await Promise.all([
      loadDrawerPrediction(`${API_BASE}/api/model-predict/${enrolmentPath}`, xgbSlot, false, signal),
      loadDrawerPrediction(`${API_BASE}/api/lstm-predict/${enrolmentPath}`, lstmSlot, true, signal),
    ]);
    if (!signal.aborted) interpretation.textContent = describeLearningSupport(xgb, lstm);
  } catch {
    if (signal.aborted) return;
    bodyEl.textContent = 'Could not load the selected enrolment.';
    renderLearningSupport(bodyEl).textContent = 'Enrolment details are unavailable. You can still open Knowledge Tracing.';
  }
}


function renderStudentDetail({ student: s, risk_profile: p }) {
  const meta = document.getElementById('modal-meta-tags');
  const body = document.getElementById('modal-drawer-body');
  meta.innerHTML = '<span class="badge">Module ' + safeText(s.code_module) + '</span><span class="badge">' +
    safeText(s.code_presentation) + '</span><span class="risk-pill ' + (p.is_at_risk ? 'at-risk' : 'safe') +
    '">Historical outcome · ' + safeText(p.final_outcome) + '</span>';
  const grid = (entries) => '<dl class="drawer-stat-grid">' + entries.map(([name,value]) =>
    '<div class="drawer-stat-item"><dt class="drawer-stat-label">' + safeText(name) +
    '</dt><dd class="drawer-stat-val">' + safeText(value) + '</dd></div>'
  ).join('') + '</dl>';
  const section = (heading, content) => '<section><h3 class="drawer-section-title">' + heading + '</h3>' + content + '</section>';
  const numeric = key => displayNumber(s[key]);
  const timing = s.registration_days_before_start;
  const registration = timing == null ? 'Unavailable' : timing === 0 ? 'On course start day' :
    Math.abs(timing) + (timing > 0 ? ' days before start' : ' days after start');
  const cues = [...p.risk_drivers, ...p.protective_factors];
  body.innerHTML =
    section('Coursework through day 28', grid([
      ['Due assessments', numeric('n_assessments_due')],
      ['Qualifying submissions', numeric('n_assessments_submitted')],
      ['Recorded grades', numeric('n_assessments_graded')],
      ['Due without qualifying submission', numeric('n_assessments_unsubmitted')],
      ['Mean recorded score', assessmentScoreLabel(s)],
      ['Late non-banked submissions', numeric('n_late_submissions')]
    ]) + '<p class="drawer-model-note">OULAD provides submission dates and recorded scores. The analysis assumes eligible grades were available by the cutoff because release dates are unavailable.</p>') +
    section('Recorded VLE activity through day 28', grid([
      ['Total recorded clicks', numeric('vle_clicks_total')],
      ['Pre-course clicks', numeric('vle_clicks_precourse')],
      ['Recorded VLE days (including pre-course)', numeric('vle_active_days')],
      ['Days since last VLE record', s.vle_days_since_last_activity == null ? 'No VLE record by cutoff' : numeric('vle_days_since_last_activity')]
    ])) +
    '<details><summary>Enrolment context</summary>' + grid([
      ['Recorded gender', ({ F: 'Female', M: 'Male' })[s.gender] ?? 'Unavailable'],
      ['Recorded age band', s.age_band],
      ['Highest recorded qualification', s.highest_education],
      ['Area-level Index of Multiple Deprivation band', s.imd_band],
      ['Studied credits', numeric('studied_credits')],
      ['Prior attempts', numeric('num_of_prev_attempts')],
      ['Registration timing', registration]
    ]) + '<p class="drawer-model-note">The deprivation band describes an area. It does not measure an individual’s circumstances.</p></details>' +
    '<details><summary>Application-defined review cues</summary><p class="drawer-model-note">These thresholds are fixed application rules. Model feature attribution was not computed.</p>' +
    (cues.length ? '<ul>' + cues.map(cue => '<li><strong>' + safeText(cue.factor) + '</strong> · ' + safeText(cue.detail) + '</li>').join('') + '</ul>'
      : '<p>No rule cues fired for the recorded inputs.</p>') + '</details>';
}



/* ==========================================================================
   Tab 7: Textbook AI Assistant
   ========================================================================== */
function renderTextbookAnswer(element, answer) {
  if (typeof window.marked?.parse === 'function' &&
      typeof window.DOMPurify?.sanitize === 'function' && window.DOMPurify.isSupported !== false) {
    try {
      const html = window.marked.parse(answer, { gfm: true, breaks: false, async: false });
      const fragment = window.DOMPurify.sanitize(html, {
        RETURN_DOM_FRAGMENT: true,
        ALLOWED_TAGS: [
          'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i',
          'table', 'thead', 'tbody', 'tr', 'th', 'td', 'blockquote', 'code', 'pre', 'a', 'del', 'hr', 'br',
        ],
        ALLOWED_ATTR: ['href', 'title', 'start', 'align', 'colspan', 'rowspan', 'class'],
        ALLOW_DATA_ATTR: false,
      });
      if (fragment?.nodeType === 11) {
        fragment.querySelectorAll('a[href]').forEach(link => {
          if (!/^(https?:\/\/|#)/i.test(link.getAttribute('href') || '')) link.removeAttribute('href');
          else link.setAttribute('rel', 'noreferrer');
        });
        fragment.querySelectorAll('table').forEach(table => {
          const scroller = document.createElement('div');
          scroller.className = 'rag-table-scroll';
          scroller.tabIndex = 0;
          scroller.setAttribute('role', 'region');
          scroller.setAttribute('aria-label', 'Scrollable answer table');
          table.before(scroller);
          scroller.append(table);
        });
        fragment.querySelectorAll('pre').forEach(block => { block.tabIndex = 0; });
        element.replaceChildren(fragment);
        element.dataset.format = 'markdown';
        return;
      }
    } catch {
      // Keep the answer available as text if the Markdown pipeline fails.
    }
  }
  element.textContent = answer;
  element.dataset.format = 'plain';
}

function renderTextbookReferences(list, sources) {
  list.replaceChildren();
  const seen = new Set();
  for (const reference of Array.isArray(sources) ? sources : []) {
    const filename = typeof reference?.source === 'string' ? reference.source.trim() : '';
    const pageNumber = Number(reference?.page);
    const page = Number.isSafeInteger(pageNumber) && pageNumber > 0 ? pageNumber : null;
    const key = JSON.stringify([filename, page]);
    if (!filename || seen.has(key)) continue;
    seen.add(key);

    const item = document.createElement('li');
    item.className = 'rag-source-item';

    const name = document.createElement('span');
    name.className = 'rag-source-name';
    const documentTitle = textbookCapabilities?.subjects?.flatMap(subject => subject.documents)
      .find(document => document.source === filename)?.title;
    name.textContent = documentTitle || filename;

    const pageLabel = document.createElement('span');
    pageLabel.className = 'rag-source-page';
    pageLabel.textContent = (page === null ? 'PDF page unavailable' : 'PDF page ' + page) +
      (documentTitle ? ' · ' + filename : '');

    item.append(name, pageLabel);
    list.append(item);
  }
  return seen.size;
}

function renderTextbookCitationStatus(element, data) {
  if (!element) return;
  element.replaceChildren();
  const validation = data?.citation_validation;
  const details = [];
  if (data?.generation_mode !== 'retrieval_only' && data?.grounding_status === 'insufficient_sources') {
    details.push('The answer reports insufficient source evidence.');
  }

  if (validation?.status === 'matched' || validation?.status === 'unmatched') {
    const matchedCount = validation.matched?.length || 0;
    const unmatchedCount = validation.unmatched?.length || 0;
    if (matchedCount) {
      details.push(`${matchedCount} ${matchedCount === 1 ? 'citation matches' : 'citations match'} the supplied page metadata. Check the passages for claim support.`);
    }
    if (unmatchedCount) {
      details.push(`${unmatchedCount} ${unmatchedCount === 1 ? 'citation' : 'citations'} could not be matched to the supplied pages.`);
    }
  } else if (validation?.status === 'missing') {
    details.push('No citations in the requested filename and PDF page format were found. The references below show the retrieved pages.');
  }

  if (details.length) {
    const summary = document.createElement('p');
    summary.textContent = details.join(' ');
    element.append(summary);
    if (validation?.unmatched?.length) {
      const list = document.createElement('ul');
      validation.unmatched.slice(0, 3).forEach(item => {
        const reference = document.createElement('li');
        reference.textContent = item.reference;
        list.append(reference);
      });
      element.append(list);
    }
  }
  element.dataset.state = validation?.status || '';
  element.hidden = details.length === 0;
}

let textbookStudyDraft = null;

function dismissTextbookStudyDraft(restore = false) {
  if (!textbookStudyDraft) return;
  if (restore) {
    document.getElementById('rag-question').value = textbookStudyDraft.question;
    document.getElementById('rag-subject').value = textbookStudyDraft.subject;
  }
  textbookStudyDraft = null;
  document.getElementById('rag-study-draft').hidden = true;
  if (restore) {
    document.getElementById('rag-orientation').hidden = false;
    document.getElementById('rag-return-learning').hidden = true;
    document.getElementById('rag-subject').dispatchEvent(new Event('change'));
    document.getElementById('rag-question').dispatchEvent(new Event('input'));
  }
}

function openTextbookStudyPrompt(prompt, activity) {
  const questionInput = document.getElementById('rag-question');
  const subjectSelect = document.getElementById('rag-subject');
  const previous = textbookStudyDraft ?? { question: questionInput.value, subject: subjectSelect.value };

  switchTab('textbook');
  subjectSelect.value = 'Computer Networks';
  questionInput.value = prompt;
  subjectSelect.dispatchEvent(new Event('change'));
  questionInput.dispatchEvent(new Event('input'));
  textbookStudyDraft = previous;
  document.getElementById('rag-study-draft').hidden = false;
  const purpose = {study: 'Targeted study', review: 'Review', reinforcement: 'Self-check practice'};
  document.getElementById('rag-study-purpose').textContent = activity?.concept_name
    ? `${purpose[activity.kind] || 'Study'} · ${activity.concept_name} · Module ${activity.module}. Review or edit the prepared question before asking.`
    : 'Study question prepared. Review or edit it before asking.';
  document.getElementById('rag-example').hidden = true;
  document.getElementById('rag-related-example').hidden = true;
  document.getElementById('rag-orientation').hidden = true;
  document.getElementById('rag-return-learning').hidden = false;
  questionInput.focus();
  questionInput.setSelectionRange(0, 0);
  questionInput.scrollTop = 0;
}

let textbookCapabilities = null;

function generationBlock() {
  if (textbookCapabilities?.generation_enabled === false) return 'External AI generation is disabled in this profile.';
  if (textbookCapabilities?.index_available === false) return 'Required textbook retrieval resources are unavailable.';
  return '';
}

function initTextbookAI() {
  const el = id => document.getElementById('rag-' + id);
  const form = el('form');
  if (!form) return;
  const question = el('question');
  const subject = el('subject');
  const ask = el('ask-btn');
  const status = el('status');
  const answer = el('answer');
  const example = el('example');
  const relatedExample = el('related-example');
  const recheck = el('recheck');
  let currentAnswer = '';
  let request = null;
  let checkVersion = 0;
  let maxLength = 2000;

  function updateStatus(state, message) {
    status.dataset.state = state;
    status.textContent = message;
  }

  function controls() {
    ask.disabled = !!request || !!generationBlock();
    ask.textContent = request ? 'Finding an answer…' : 'Ask Textbook AI';
    el('cancel-request').hidden = !request;
  }

  function cancelWaiting() {
    if (!request) return;
    request.abort();
    request = null;
    controls();
    el('orientation').hidden = false;
    updateStatus('empty', 'Stopped waiting in this browser. Work already accepted by the server may continue.');
  }

  function updateCounter() {
    el('question-count').textContent = question.value.length.toLocaleString() + ' / ' +
      maxLength.toLocaleString() + ' characters · Ctrl or ⌘ + Enter';
  }

  function updateSubject() {
    const entry = textbookCapabilities?.subjects?.find(item => item.subject === subject.value);
    const inventory = el('source-inventory');
    inventory.replaceChildren();
    example.hidden = !entry || !!textbookStudyDraft;
    relatedExample.hidden = !entry?.related_example || !!textbookStudyDraft;
    if (!entry) return;
    example.textContent = entry.example;
    relatedExample.textContent = entry.related_example || '';
    const scope = document.createElement('p');
    scope.textContent = entry.scope;
    const list = document.createElement('ul');
    for (const item of entry.documents) {
      const row = document.createElement('li');
      row.textContent = item.title + (item.chunks ? ' · ' + item.chunks.toLocaleString() +
        ' passages across ' + item.indexed_pages.toLocaleString() + ' indexed pages' : ' · Index coverage unavailable');
      list.append(row);
    }
    const model = document.createElement('p');
    model.textContent = 'Semantic embedding model: ' + textbookCapabilities.embedding_model + '.';
    inventory.append(scope, list, model);
  }

  async function checkAvailability() {
    const version = ++checkVersion;
    recheck.hidden = true;
    el('capability').textContent = 'Checking textbook availability…';
    try {
      const response = await fetch(API_BASE + '/api/rag/capabilities');
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (version !== checkVersion) return;
      if (typeof data.generation_enabled !== 'boolean' || typeof data.index_available !== 'boolean') throw new Error();
      textbookCapabilities = data;
      if (Number.isInteger(data.max_question_length) && data.max_question_length > 0) {
        maxLength = question.maxLength = data.max_question_length;
      }
      el('capability').textContent = generationBlock() || 'Generation is enabled by configuration. Provider availability is unverified.';
      if (!data.generation_enabled && !data.index_available) {
        el('capability').textContent += ' Required textbook retrieval resources are also unavailable.';
      }
      recheck.hidden = data.index_available;
    } catch {
      if (version !== checkVersion) return;
      el('capability').textContent = generationBlock() || 'Textbook configuration and readiness are unknown.';
      recheck.hidden = false;
    }
    updateCounter();
    updateSubject();
    controls();
    if (status.dataset.state === 'empty' && !request && generationBlock()) {
      updateStatus('empty', 'Generation is unavailable for this workspace. You can still inspect source coverage and prepare a draft.');
    }
  }

  question.addEventListener('input', () => {
    el('question-error').hidden = true;
    question.removeAttribute('aria-invalid');
    updateCounter();
  });
  subject.addEventListener('change', () => {
    cancelWaiting();
    dismissTextbookStudyDraft();
    updateSubject();
  });
  for (const suggestion of [example, relatedExample]) {
    suggestion.addEventListener('click', () => {
      cancelWaiting();
      question.value = suggestion.textContent;
      question.dispatchEvent(new Event('input'));
      question.focus();
    });
  }
  el('cancel-request').addEventListener('click', () => { cancelWaiting(); question.focus(); });
  el('recheck').addEventListener('click', checkAvailability);
  el('return-learning').addEventListener('click', openLearningSupport);
  el('cancel-study-draft').addEventListener('click', () => {
    dismissTextbookStudyDraft(true);
    el('orientation').hidden = false;
    updateSubject();
    updateCounter();
    question.focus();
  });
  question.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (!ask.disabled) form.requestSubmit();
    }
  });
  el('copy-btn').addEventListener('click', async () => {
    if (!currentAnswer) return;
    const copied = currentAnswer;
    let message;
    try {
      await navigator.clipboard.writeText(copied);
      message = 'Answer copied.';
    } catch {
      message = 'Select the answer text to copy it.';
    }
    if (copied === currentAnswer) {
      el('copy-status').hidden = false;
      el('copy-status').textContent = message;
    }
  });
  updateCounter();
  checkAvailability();

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (request || generationBlock()) return;
    const draft = question.value.trim();
    const topic = subject.value;
    if (!draft || draft.length > maxLength) {
      const error = el('question-error');
      error.textContent = draft ? 'Use at most ' + maxLength.toLocaleString() + ' characters.' : 'Enter a question to continue.';
      error.hidden = false;
      question.setAttribute('aria-invalid', 'true');
      question.focus();
      return;
    }

    dismissTextbookStudyDraft();
    currentAnswer = '';
    request = new AbortController();
    const { signal } = request;
    controls();
    for (const id of ['answer', 'references', 'copy-btn', 'copy-status', 'orientation']) el(id).hidden = true;
    answer.replaceChildren();
    el('sources').replaceChildren();
    el('copy-status').textContent = '';
    el('submitted-subject').textContent = topic;
    el('submitted-question').textContent = draft;
    el('submitted').hidden = false;
    updateStatus('loading', 'Searching the selected sources and preparing an answer…');
    renderTextbookCitationStatus(el('citation-status'));
    if (window.matchMedia?.('(max-width: 760px)')?.matches) status.closest('.rag-reader')?.scrollIntoView({ block: 'start' });

    try {
      const response = await fetch(API_BASE + '/api/rag/ask', {
        method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: draft, subject: topic, top_k: 5 }),
      });
      const data = await response.json().catch(() => null);
      if (signal.aborted) return;
      if (!response.ok) {
        throw new Error(typeof data?.detail === 'string' ? data.detail : 'Textbook AI could not complete the request.');
      }
      if (typeof data?.answer !== 'string' || !data.answer.trim()) throw new Error('No answer was returned. Please try again.');

      currentAnswer = data.answer.trim();
      renderTextbookAnswer(answer, currentAnswer);
      answer.hidden = el('copy-btn').hidden = false;
      const references = el('references');
      references.hidden = renderTextbookReferences(el('sources'), data.sources) === 0;
      renderTextbookCitationStatus(el('citation-status'), data);
      const legacyMode = data.fallback ? (data.provider === 'OpenRouter (Backup)' ? 'backup' : 'retrieval_only') : 'primary';
      switch (data.generation_mode ?? legacyMode) {
        case 'backup':
          updateStatus('backup', data.provider === 'OpenRouter (Backup)' ? 'Generated with OpenRouter, the backup provider.' :
            'Generated via the backup provider' + (data.provider ? ' · ' + data.provider : '') + '.');
          break;
        case 'retrieval_only':
          updateStatus('retrieval_only', data.grounding_status === 'insufficient_sources'
            ? (references.hidden ? 'No usable passages were available in the selected sources.' :
              'The retrieved passages do not cover the full question.')
            : 'Answer generation is unavailable. Showing retrieved passages.');
          break;
        default:
          updateStatus('primary', 'Generated with ' + (data.provider || 'Textbook AI') + '.');
      }
    } catch (error) {
      if (signal.aborted) return;
      updateStatus('error', error instanceof TypeError ? 'Could not reach Textbook AI. Please try again.' : error.message);
      el('orientation').hidden = false;
    } finally {
      if (!signal.aborted) {
        request = null;
        controls();
      }
    }
  });
}
// ==========================================================================
// Tab 8: Computer Networks Knowledge Tracing
// ==========================================================================
function practiceLaunchButton(activity, openPractice, guided = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-outline cn-practice-launch';
  button.textContent = guided ? 'Learn with hints' : 'Practice this concept';
  button.setAttribute('aria-label', guided ? `Learn ${activity.concept_name} with hints` : `Practice ${activity.concept_name}`);
  button.addEventListener('click', () => openPractice(activity, guided));
  return button;
}

function initCNPractice(getSessionId) {
  const panel = document.getElementById('cn-practice');
  const title = document.getElementById('cn-practice-title');
  const topic = document.getElementById('cn-practice-topic');
  const back = document.getElementById('cn-practice-return');
  const generate = document.getElementById('cn-practice-generate');
  const status = document.getElementById('cn-practice-status');
  const form = document.getElementById('cn-practice-question');
  const prompt = document.getElementById('cn-practice-prompt');
  const options = document.getElementById('cn-practice-options');
  const check = document.getElementById('cn-practice-check');
  const feedback = document.getElementById('cn-practice-feedback');
  const verdict = document.getElementById('cn-practice-verdict');
  const explanation = document.getElementById('cn-practice-explanation');
  const objective = document.getElementById('cn-practice-objective');
  const sources = document.getElementById('cn-practice-sources');
  const guideControls = document.getElementById('cn-guided-controls');
  const guideStage = document.getElementById('cn-guided-stage');
  const reasoning = document.getElementById('cn-guided-reasoning');
  const hints = document.getElementById('cn-guided-hints');
  const hintButton = document.getElementById('cn-guided-hint');
  const reflection = document.getElementById('cn-guided-reflection');
  const reflectionSummary = document.getElementById('cn-guided-summary');
  const notes = document.getElementById('cn-guided-notes');
  const outcomes = {
    insufficient_evidence: 'The textbook passages did not provide enough evidence for a question on this concept.',
    generation_unavailable: 'Question generation is temporarily unavailable. You can try again or return to your plan.',
    invalid_response: 'The generated question could not be checked against the source and format requirements. Try another request.',
  };

  let context;
  let controller;
  let itemId;
  let selected;
  let guide;

  function setStatus(message, state = '') {
    status.textContent = message;
    status.dataset.state = state;
  }

  function clearItem() {
    itemId = null;
    selected = null;
    check.disabled = true;
    form.hidden = true;
    feedback.hidden = true;
    prompt.textContent = '';
    options.replaceChildren();
    sources.replaceChildren();
    verdict.textContent = '';
    explanation.textContent = '';
    objective.textContent = '';
    guide = null;
    guideControls.hidden = true;
    guideStage.hidden = true;
    hintButton.hidden = true;
    reasoning.value = '';
    reasoning.disabled = false;
    hints.replaceChildren();
    reflection.hidden = true;
    reflectionSummary.textContent = '';
    notes.textContent = '';
    check.textContent = 'Check answer';
  }

  function reset() {
    controller?.abort();
    controller = null;
    context = null;
    clearItem();
    panel.hidden = true;
    generate.disabled = false;
    generate.hidden = false;
    generate.textContent = 'Generate question';
    setStatus('');
  }

  function post(suffix, body, signal) {
    return fetch(`${API_BASE}/api/cn-knowledge-tracing/sessions/${encodeURIComponent(context.session)}/practice${suffix}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal, body: JSON.stringify(body),
    });
  }

  back.addEventListener('click', () => {
    reset();
    document.getElementById('cn-study-plan-title').focus();
  });

  generate.addEventListener('click', async () => {
    if (!context || controller || context.session !== getSessionId()) return;
    const unavailable = generationBlock();
    if (unavailable) {
      setStatus(unavailable, 'error');
      return;
    }
    controller = new AbortController();
    const { signal } = controller;
    generate.disabled = true;
    clearItem();
    setStatus('Finding textbook evidence and generating one question…', 'loading');
    try {
      const request = { concept_id: context.concept_id, module: context.module };
      if (context.guided) request.mode = 'guided';
      const response = await post('', request, signal);
      if (signal.aborted) return;
      if (response.status === 409) {
        setStatus('A practice request is already in progress. Please wait and try again.', 'error');
        return;
      }
      if (response.status === 404) {
        const data = await response.json().catch(() => null);
        if (signal.aborted) return;
        setStatus(data?.detail === 'Diagnostic session not found or expired.'
          ? CN_EXPIRED_MESSAGE : 'This concept is unavailable. Return to your study plan.', 'error');
        return;
      }
      if (response.status === 429 || response.status === 503) {
        const data = await response.json().catch(() => null);
        if (!signal.aborted) setStatus(typeof data?.detail === 'string'
          ? data.detail : outcomes.generation_unavailable, 'error');
        return;
      }
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (signal.aborted) return;
      if (data.session_id !== context.session || context.session !== getSessionId()) return;
      if (data.status !== 'ready') {
        setStatus(outcomes[data.status] || outcomes.invalid_response,
          data.status === 'insufficient_evidence' ? 'empty' : 'error');
        return;
      }
      if (data.concept_id !== context.concept_id || data.module !== context.module ||
          (context.guided && (data.mode !== 'guided' || data.stage !== 'predict' || data.revision !== 0)) ||
          typeof data.item_id !== 'string' || !data.item_id ||
          typeof data.question !== 'string' || !data.question.trim() || !data.options ||
          Object.keys(data.options).length !== 4 ||
          !['A', 'B', 'C', 'D'].every(key => typeof data.options[key] === 'string' && data.options[key].trim())) {
        setStatus(outcomes.invalid_response, 'error');
        return;
      }

      itemId = data.item_id;
      if (context.guided) {
        guide = { stage: 'predict', revision: data.revision };
        guideControls.hidden = false;
        guideStage.hidden = false;
        guideStage.textContent = '1. Make a prediction. What makes your choice plausible?';
        check.textContent = 'Save prediction';
      }
      prompt.textContent = data.question;
      for (const [key, value] of Object.entries(data.options)) {
        const label = document.createElement('label');
        label.className = 'cn-option';
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'cn-practice-answer';
        radio.value = key;
        radio.addEventListener('change', () => { selected = key; check.disabled = false; });
        const text = document.createElement('span');
        text.textContent = `${key}. ${value}`;
        label.append(radio, text);
        options.appendChild(label);
      }
      form.hidden = false;
      generate.hidden = true;
      setStatus('');
      prompt.focus();
    } catch {
      if (!signal.aborted) setStatus(outcomes.generation_unavailable, 'error');
    } finally {
      if (!signal.aborted) {
        controller = null;
        generate.disabled = itemId !== null;
        if (!itemId) generate.textContent = 'Try another question';
      }
    }
  });

  async function submitPractice(action) {
    if (!context || !itemId || !selected || controller || context.session !== getSessionId()) return;
    controller = new AbortController();
    const { signal } = controller;
    check.disabled = true;
    hintButton.disabled = true;
    reasoning.disabled = true;
    const radios = options.querySelectorAll('input');
    radios.forEach(radio => { radio.disabled = true; });
    setStatus(action === 'hint' ? 'Getting a reasoning hint…' : 'Saving your response…', 'loading');
    try {
      const body = guide ? { action, revision: guide.revision } : {};
      if (action !== 'hint') {
        body.selected_option = selected;
        if (guide) body.reasoning = reasoning.value;
      }
      const response = await post(`/${encodeURIComponent(itemId)}/${guide ? 'guide' : 'answer'}`, body, signal);
      if (signal.aborted) return;
      if (response.status === 409) {
        const error = await response.json();
        if (signal.aborted) return;
        if (error.detail?.code === 'practice_busy') {
          setStatus('Another practice request is in progress. Wait and check your answer again.', 'error');
          return;
        }
      }
      if (response.status === 404) {
        setStatus(CN_EXPIRED_MESSAGE, 'error');
        return;
      }
      if (response.status === 409) {
        clearItem();
        setStatus('This question is no longer active. Generate another question to continue.', 'error');
        return;
      }
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (signal.aborted || context.session !== getSessionId()) return;
      if (data.item_id !== itemId) throw new Error();
      if (guide && action !== 'reveal') {
        guide = { stage: data.stage, revision: data.revision };
        guideStage.textContent = '2. Reconsider. Keep or revise your answer. Reveal it when you are ready.';
        check.textContent = 'Reveal answer';
        hintButton.hidden = !data.hints_remaining;
        if (data.hint) {
          const entry = document.createElement('li');
          entry.textContent = data.hint.text;
          hints.appendChild(entry);
        }
        setStatus(data.hint ? 'General reasoning hint added.' : 'Prediction saved.');
        if (action === 'predict' || hintButton.hidden) guideStage.focus();
        return;
      }
      verdict.textContent = `${data.correct ? 'Correct' : 'Incorrect'} · Answer ${data.correct_option}`;
      explanation.textContent = data.explanation;
      objective.textContent = `Learning objective: ${data.learning_objective}`;
      for (const source of data.sources) {
        const entry = document.createElement('li');
        entry.textContent = `${source.source} · PDF page ${source.page} · ${source.passage_id}`;
        sources.appendChild(entry);
      }
      if (guide) {
        guideStage.textContent = '3. Reflect on your answer.';
        hintButton.hidden = true;
        reflection.hidden = false;
        const change = data.initial_option === data.selected_option
          ? `You kept answer ${data.selected_option}.` : `You revised from ${data.initial_option} to ${data.selected_option}.`;
        reflectionSummary.textContent = `${change} Hints used: ${data.hints_used}.`;
        const initialNote = data.initial_reasoning && data.initial_reasoning !== data.reasoning
          ? `Initial reasoning: ${data.initial_reasoning}` : '';
        const finalNote = data.reasoning ? `Your reasoning: ${data.reasoning}` : '';
        notes.textContent = [initialNote, finalNote].filter(Boolean).join('\n');
      }
      itemId = null;
      feedback.hidden = false;
      setStatus('');
      verdict.focus();
    } catch {
      if (!signal.aborted) setStatus(guide ? 'This step could not be saved. Try again.' :
        'Your answer could not be checked. Try again.', 'error');
    } finally {
      if (!signal.aborted) {
        controller = null;
        if (itemId !== null) {
          check.disabled = false;
          hintButton.disabled = false;
          reasoning.disabled = false;
          radios.forEach(radio => { radio.disabled = false; });
        } else {
          generate.textContent = 'Try another question';
          generate.disabled = false;
          generate.hidden = false;
        }
      }
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    return submitPractice(guide ? (guide.stage === 'predict' ? 'predict' : 'reveal') : 'answer');
  });
  hintButton.addEventListener('click', () => submitPractice('hint'));

  reset();
  return {
    open(activity, guided = false) {
      const session = getSessionId();
      if (!session) return;
      reset();
      context = { session, concept_id: activity.concept_id, module: activity.module, guided };
      title.textContent = guided ? 'Guided learning' : 'Concept practice';
      topic.textContent = `${activity.concept_name} · Module ${activity.module}`;
      panel.hidden = false;
      const unavailable = generationBlock();
      if (unavailable) {
        generate.disabled = true;
        setStatus(unavailable + ' You can continue the diagnostic or prepare a study question.', 'empty');
      }
      title.focus();
    },
    reset,
  };
}

function initStudyPlanner(getSessionId, openAssessment, openPractice) {
  const form = document.getElementById('cn-plan-form');
  const date = document.getElementById('cn-plan-date');
  const duration = document.getElementById('cn-plan-minutes');
  const generate = document.getElementById('cn-plan-generate');
  const status = document.getElementById('cn-plan-status');
  const result = document.getElementById('cn-plan-result');
  const summary = document.getElementById('cn-plan-summary');
  const activities = document.getElementById('cn-plan-activities');
  const deferred = document.getElementById('cn-plan-deferred');
  const deferredSummary = document.getElementById('cn-plan-deferred-summary');
  const deferredList = document.getElementById('cn-plan-deferred-list');
  const labels = { study: 'Targeted study', assessment: 'Diagnostic evidence', reinforcement: 'Self-check practice', review: 'Unassessed review' };
  const today = new Date();
  date.value = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
    .map(value => String(value).padStart(2, '0')).join('-');

  let controller;
  let evidenceRevision = 0;
  let requested = false;

  function showStatus(message, state = '') {
    status.textContent = message;
    status.dataset.state = state;
  }

  function invalidate(message) {
    controller?.abort();
    controller = null;
    result.hidden = true;
    summary.textContent = '';
    activities.replaceChildren();
    deferredList.replaceChildren();
    deferred.hidden = true;
    deferred.open = false;
    generate.disabled = !getSessionId();
    generate.textContent = requested ? 'Regenerate plan' : 'Generate plan';
    showStatus(message);
  }

  function observe(revision) {
    if (!(revision > evidenceRevision)) return;
    evidenceRevision = revision;
    if (requested && getSessionId()) {
      invalidate('New diagnostic evidence. Regenerate your plan to use your latest answers.');
    }
  }

  function renderPlan(plan) {
    summary.textContent = `${plan.study_date} · ${plan.available_minutes} min available · ` +
      `${plan.allocated_minutes} min planned · ${plan.remaining_minutes} min unallocated`;
    for (const activity of plan.activities) {
      const item = document.createElement('li');
      const title = document.createElement('strong');
      title.textContent = activity.concept_name;
      const meta = document.createElement('p');
      meta.className = 'cn-plan-activity-meta';
      meta.textContent = `${labels[activity.kind]} · Module ${activity.module} · est. ${activity.minutes} min`;
      const reason = document.createElement('p');
      reason.textContent = activity.reason;
      item.append(title, meta, reason);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-outline';
      if (activity.prompt) {
        button.textContent = activity.kind === 'reinforcement' ? 'Practice with Textbook AI' : 'Study with Textbook AI';
        button.setAttribute('aria-label', `${button.textContent}: ${activity.concept_name}`);
        button.addEventListener('click', () => openTextbookStudyPrompt(activity.prompt, activity));
        if (activity.in_session_scope) item.append(practiceLaunchButton(activity, openPractice),
          practiceLaunchButton(activity, openPractice, true));
      } else {
        const action = document.createElement('p');
        action.textContent = activity.action;
        item.appendChild(action);
        button.textContent = 'Open unused question';
        button.addEventListener('click', () => openAssessment(activity));
      }
      item.appendChild(button);
      activities.appendChild(item);
    }
    for (const step of plan.deferred) {
      const item = document.createElement('li');
      const reasonLabel = { prerequisites: 'Prerequisites', different_session: 'Outside this session', time_budget: 'Time budget' };
      const category = reasonLabel[step.reason_code];
      item.textContent = `${step.concept_name} · Module ${step.module}. ${category ? category + ' · ' : ''}${step.reason}`;
      deferredList.appendChild(item);
    }
    deferred.hidden = plan.deferred.length === 0;
    deferredSummary.textContent = `${plan.deferred.length} deferred ${plan.deferred.length === 1 ? 'activity' : 'activities'}`;
    result.hidden = false;
    const message = !plan.activities.length ? 'No useful activity fits the current evidence and study time.'
      : plan.evidence_revision === 0 ? 'Start with assessment to collect evidence for later study.'
      : 'Plan ready. Diagnostic answers determine prerequisite readiness.';
    showStatus(message, plan.activities.length ? 'ready' : 'empty');
  }

  form.addEventListener('input', () => {
    if (requested && getSessionId()) {
      invalidate('Study preferences changed. Regenerate your plan for the new date or duration.');
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const session = getSessionId();
    if (!session) return;

    requested = true;
    invalidate('Generating your study plan…');
    controller = new AbortController();
    const { signal } = controller;
    const inputs = { study_date: date.value, available_minutes: Number(duration.value) };
    generate.disabled = true;
    try {
      const response = await fetch(`${API_BASE}/api/cn-knowledge-tracing/sessions/${encodeURIComponent(session)}/study-plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify(inputs),
      });
      if (!response.ok) {
        if (response.status === 404) throw new Error(CN_EXPIRED_MESSAGE);
        if (response.status === 422) throw new Error('Choose a valid date and one of the available study durations.');
        throw new Error('Your plan could not be generated. Please try again.');
      }
      const plan = await response.json();
      if (signal.aborted || getSessionId() !== session) return;
      if (plan.session_id !== session || plan.evidence_revision < evidenceRevision ||
          inputs.study_date !== date.value || inputs.available_minutes !== Number(duration.value)) {
        showStatus('This plan is outdated. Regenerate it using your current study preferences and evidence.');
        return;
      }
      evidenceRevision = plan.evidence_revision;
      renderPlan(plan);
    } catch (error) {
      if (!signal.aborted) showStatus(error.message, 'error');
    } finally {
      if (!signal.aborted) {
        controller = null;
        generate.disabled = !getSessionId();
      }
    }
  });

  return {
    reset(message = '') {
      evidenceRevision = 0;
      requested = false;
      invalidate(message);
    },
    invalidate,
    observe,
  };
}

function initKnowledgeTracing() {
  const startButton = document.getElementById('cn-start-btn');
  const resumeButton = document.getElementById('cn-resume-btn');
  const moduleSelect = document.getElementById('cn-module-select');
  const moduleCount = document.getElementById('cn-module-count');
  const status = document.getElementById('cn-session-status');
  const questionContainer = document.getElementById('cn-question-container');
  const progress = document.getElementById('cn-question-progress');
  const questionText = document.getElementById('cn-question-text');
  const optionsContainer = document.getElementById('cn-answer-options');
  const submitButton = document.getElementById('cn-submit-answer-btn');
  const feedback = document.getElementById('cn-answer-feedback');
  const masteryContainer = document.getElementById('cn-mastery-container');
  const masteryTitle = document.getElementById('cn-mastery-title');
  const masteryReport = document.getElementById('cn-mastery-report');
  const prerequisiteReport = document.getElementById('cn-prerequisite-report');
  const returnDiagnostic = document.getElementById('cn-return-diagnostic');
  const progressStatus = document.getElementById('cn-progress-status');
  const progressSummary = document.getElementById('cn-progress-summary');
  const retryReport = document.getElementById('cn-retry-progress');
  const retryModules = document.getElementById('cn-retry-modules');
  const viewProgress = document.getElementById('cn-view-progress');
  const coaching = document.getElementById('cn-coaching');
  const coachingList = document.getElementById('cn-coaching-list');
  const orderedButton = document.getElementById('cn-ordered-question');

  if (!startButton || !moduleSelect || !moduleCount || !submitButton) {
    console.error('Knowledge Tracing elements not found.');
    return;
  }

  let sessionId = null;
  let sessionModule = null;
  let questions = [];
  let currentIndex = 0;
  let selectedOption = null;
  let answered = false;
  let activeView = 'diagnostic';
  let retryToken;
  let orderedIndex = null;
  let answerUnconfirmed = false;
  const acceptedQuestions = new Set();
  const questionDrafts = new Map();
  let sessionController;
  let masteryController;
  const availableModules = new Map();
  const currentSession = () => sessionId;
  const practice = initCNPractice(currentSession);
  const planner = initStudyPlanner(
    currentSession,
    openAssessment,
    practice.open,
  );

  const moduleKey = value => value === 'all' ? null : Number(value);
  const moduleName = module => module === null ? 'all-module' : 'Module ' + module;

  function showModuleCount() {
    const key = moduleKey(moduleSelect.value);
    const module = availableModules.get(key);
    if (module) {
      moduleCount.textContent = `${module.question_count} draft questions across ${module.concept_count ?? 'available'} concepts.` +
        (key === null ? ' This longer diagnostic collects cross-module prerequisite evidence in one session.' : '');
    }
  }

  async function loadModules() {
    retryModules.hidden = true;
    try {
      const response = await fetch(`${API_BASE}/api/cn-knowledge-tracing/modules`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not load diagnostic modules.');

      availableModules.clear();
      for (const module of data.modules) availableModules.set(module.module, module);
      if ([1, 2, 3, 4, 5].every(module => availableModules.has(module))) {
        availableModules.set(null, {
          concept_count: data.modules.reduce((sum, module) => sum + module.concept_count, 0),
          question_count: data.modules.reduce((sum, module) => sum + module.question_count, 0),
        });
      }
      const options = Array.from(moduleSelect.options);
      for (const option of options) {
        option.disabled = !availableModules.has(moduleKey(option.value));
      }
      const firstAvailable = options.find(option => !option.disabled);
      if (!firstAvailable) {
        moduleCount.textContent = 'No diagnostic modules are available.';
        retryModules.hidden = false;
        return;
      }
      moduleSelect.value = firstAvailable.value;
      moduleSelect.disabled = false;
      startButton.disabled = false;
      showModuleCount();
    } catch (error) {
      moduleCount.textContent = error.message;
      retryModules.hidden = false;
    }
  }

  moduleSelect.addEventListener('change', showModuleCount);
  retryModules.addEventListener('click', loadModules);
  resumeButton.addEventListener('click', () => {
    if (!sessionId) return;
    const practicePanel = document.getElementById('cn-practice');
    const planResult = document.getElementById('cn-plan-result');
    if (!masteryContainer.hidden && !practicePanel.hidden) document.getElementById('cn-practice-title').focus();
    else if (!masteryContainer.hidden && !planResult.hidden) document.getElementById('cn-study-plan-title').focus();
    else if (activeView === 'progress') masteryTitle.focus();
    else progress.focus();
  });
  loadModules();

  function renderQuestion() {
    const item = questions[currentIndex];

    selectedOption = questionDrafts.get(item.question_id) ?? null;
    answered = false;
    retryToken = window.crypto?.randomUUID?.();

    updateQuestionMeta();

    questionText.textContent = item.question;
    optionsContainer.replaceChildren();
    feedback.textContent = '';

    Object.entries(item.options).forEach(([key, value]) => {
      const label = document.createElement('label');
      label.className = 'cn-option';

      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'cn-answer';
      radio.value = key;
      radio.checked = key === selectedOption;

      radio.addEventListener('change', () => {
        selectedOption = key;
        questionDrafts.set(item.question_id, key);
        submitButton.disabled = false;
      });

      const text = document.createElement('span');
      text.textContent = `${key}. ${value}`;

      label.append(radio, text);
      optionsContainer.appendChild(label);
    });

    submitButton.disabled = !selectedOption;
    submitButton.textContent = 'Submit Answer';
  }

  function updateQuestionMeta() {
    const item = questions[currentIndex];
    const targeted = orderedIndex !== null;
    const meter = document.getElementById('cn-completion-meter');
    meter.max = questions.length;
    meter.value = acceptedQuestions.size;
    progress.textContent = targeted && item?.concept_name
      ? `Targeted assessment · ${item.concept_name}`
      : `Question ${currentIndex + 1} of ${questions.length}`;
    orderedButton.hidden = !targeted || answerUnconfirmed;
    document.getElementById('cn-question-meta').textContent =
      `${acceptedQuestions.size} of ${questions.length} answered · ${targeted ? 'Targeted evidence' : moduleName(sessionModule) + ' diagnostic'}` +
      (!targeted && item?.concept_name ? ' · ' + item.concept_name : '');
  }

  const unused = item => !acceptedQuestions.has(item.question_id);

  function nextOrderedQuestion() {
    if (answerUnconfirmed) return;
    const index = orderedIndex ?? currentIndex;
    orderedIndex = null;
    const forward = questions.findIndex((item, position) => position >= index && unused(item));
    currentIndex = forward >= 0 ? forward : questions.findIndex(unused);
    if (currentIndex < 0) {
      currentIndex = questions.length;
      status.textContent = 'Diagnostic complete. Review your evidence and choose a study or practice activity.';
      return loadMasteryReport();
    }
    renderQuestion();
    showDiagnostic();
  }

  function openAssessment(activity) {
    if (!sessionId) return;
    if (answerUnconfirmed) {
      showDiagnostic();
      feedback.textContent = 'Resolve the current answer before opening another question. Retry to recover its feedback.';
      return;
    }
    const target = questions.findIndex(item => item.concept_id === activity.concept_id && unused(item));
    if (target < 0) {
      progressStatus.textContent = 'No unused questions remain for this concept here. Refresh progress or select a study activity.';
      return;
    }
    if (orderedIndex === null) orderedIndex = currentIndex;
    currentIndex = target;
    renderQuestion();
    showDiagnostic();
  }

  orderedButton.addEventListener('click', nextOrderedQuestion);

  function clearMasteryReport() {
    masteryController?.abort();
    progressStatus.textContent = '';
    progressSummary.textContent = '';
    document.getElementById('cn-completion-note').hidden = true;
    retryReport.hidden = true;
    coaching.hidden = true;
    coachingList.replaceChildren();
    masteryReport.replaceChildren();
    prerequisiteReport.replaceChildren();
  }

  function showDiagnostic() {
    if (!sessionId || currentIndex >= questions.length) return;
    activeView = 'diagnostic';
    masteryController?.abort();
    masteryContainer.hidden = true;
    questionContainer.hidden = false;
    progress.focus();
  }

  function expireDiagnostic() {
    sessionController?.abort();
    masteryController?.abort();
    sessionId = null;
    questionContainer.hidden = true;
    masteryContainer.hidden = true;
    resumeButton.hidden = true;
    startButton.textContent = 'Start diagnostic session';
    practice.reset();
    planner.reset();
    status.textContent = CN_EXPIRED_MESSAGE;
    startButton.focus();
  }

  function renderCoachingRecommendations(steps) {
    const labels = { study: 'Study', assessment: 'Diagnostic evidence', reinforcement: 'Practice', review: 'Unassessed review' };
    coachingList.replaceChildren();
    for (const step of steps) {
      const item = document.createElement('li');
      const heading = document.createElement('strong');
      heading.textContent = `${labels[step.kind]} · ${step.concept_name} · Module ${step.module}`;
      const reason = document.createElement('p');
      reason.textContent = step.reason;
      item.append(heading, reason);

      if (step.kind === 'assessment') {
        const action = document.createElement('p');
        action.textContent = step.action;
        item.appendChild(action);
        if (step.in_session_scope && step.remaining_questions) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'btn btn-outline';
          button.textContent = 'Open unused question';
          button.addEventListener('click', () => openAssessment(step));
          item.appendChild(button);
        }
      } else if (step.prompt) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-outline';
        button.textContent = 'Study with Textbook AI';
        button.setAttribute('aria-label', `Study ${step.concept_name} with Textbook AI`);
        button.addEventListener('click', () => openTextbookStudyPrompt(step.prompt, step));
        item.appendChild(button);
        item.appendChild(practiceLaunchButton(step, practice.open));
        item.appendChild(practiceLaunchButton(step, practice.open, true));
      }
      coachingList.appendChild(item);
    }
    coaching.hidden = steps.length === 0;
  }

  async function loadMasteryReport(focus = true) {
    if (!sessionId) return;
    activeView = 'progress';
    questionContainer.hidden = true;
    masteryContainer.hidden = false;
    returnDiagnostic.hidden = currentIndex >= questions.length;
    retryReport.hidden = true;
    progressStatus.textContent = 'Loading learning progress…';
    if (focus) masteryTitle.focus();
    masteryController?.abort();
    masteryController = new AbortController();
    const { signal } = masteryController;
    try {
      const response = await fetch(
        `${API_BASE}/api/cn-knowledge-tracing/sessions/${sessionId}/mastery`,
        { signal }
      );

      if (!response.ok) {
        if (signal.aborted) return;
        if (response.status === 404) { expireDiagnostic(); return; }
        throw new Error('Could not load learning progress.');
      }

      const data = await response.json();
      if (signal.aborted || activeView !== 'progress') return;
      planner.observe(data.evidence_revision);
      progressStatus.textContent = '';
      masteryReport.replaceChildren();
      const rows = data.mastery_report || [];
      const attempted = rows.filter(item => item.questions_attempted > 0).length;
      progressSummary.textContent = `${data.evidence_revision ?? 0} of ${questions.length} questions answered · ${attempted} of ${rows.length} concepts assessed · ${moduleName(sessionModule)} diagnostic`;
      document.getElementById('cn-completion-note').hidden = data.evidence_revision !== questions.length;
      const criteria = data.criteria;
      const parameters = data.bkt_parameters;
      document.getElementById('cn-bkt-method').textContent = criteria && parameters
        ? `Bayesian Knowledge Tracing updates the estimate for the answered concept from correct or incorrect responses. Configured initial mastery ${parameters.initial_mastery}, learning ${parameters.learn_probability}, guessing ${parameters.guess_probability}, and slipping ${parameters.slip_probability}. Readiness uses at least ${criteria.minimum_attempts} attempts and a ${Math.round(criteria.mastery_threshold * 100)}% estimate. These are prototype settings. VTU proficiency has not been calibrated or validated.`
        : 'Bayesian Knowledge Tracing updates a concept estimate with each diagnostic response.';

      rows.forEach(item => {
        const row = document.createElement('div');
        row.className = 'cn-mastery-row';

        const name = document.createElement('span');
        name.textContent = item.concept_name + (item.module ? ' · Module ' + item.module : '');

        const value = document.createElement('strong');
        value.textContent = item.questions_attempted === 0
          ? 'Not assessed'
          : criteria && item.questions_attempted < criteria.minimum_attempts
            ? `${item.mastery_percentage}% provisional estimate · Insufficient evidence for readiness`
            : `${item.mastery_percentage}% estimated mastery` + (criteria
              ? (item.mastery >= criteria.mastery_threshold ? ' · Meets configured criterion' : ' · Below configured criterion') : '');

        const attempts = document.createElement('small');
        attempts.textContent = `${item.questions_attempted} attempted` +
          (Number.isInteger(item.remaining_questions) ? ` · ${item.remaining_questions} unused` : '');

        row.append(name, value, attempts);
        masteryReport.appendChild(row);
      });

      prerequisiteReport.replaceChildren();

      (data.prerequisite_report || []).forEach(item => {
        const row = document.createElement('details');
        row.className = 'cn-prerequisite-row';

        const name = document.createElement('summary');
        name.textContent = item.concept_name;

        const readiness = document.createElement('span');
        readiness.className = 'cn-prerequisite-status';
        readiness.textContent = `Readiness: ${item.readiness}`;

        const recommendation = document.createElement('p');
        recommendation.textContent = item.recommendation;

        name.append(readiness);
        row.append(name, recommendation);

        if (item.prerequisites && item.prerequisites.length > 0) {
          const list = document.createElement('ul');

          item.prerequisites.forEach(prerequisite => {
            const entry = document.createElement('li');
            const attempts = prerequisite.questions_attempted;
            const details = [`Module ${prerequisite.module}`, `${attempts} ${attempts === 1 ? 'attempt' : 'attempts'}`];
            if (!prerequisite.in_session_scope) details.push('outside this session');
            if (prerequisite.status !== 'Insufficient evidence') {
              details.push(`${prerequisite.mastery_percentage}% estimated mastery`);
            }
            entry.textContent =
              `${prerequisite.concept_name}: ${prerequisite.status} (${details.join(' · ')})`;
            list.appendChild(entry);
          });

          row.appendChild(list);
        }

        prerequisiteReport.appendChild(row);
      });

      if (data.evidence_revision === 0) {
        renderCoachingRecommendations([]);
        progressStatus.textContent = 'Start by answering diagnostic questions. Early plans prioritize collecting evidence.';
      } else {
        renderCoachingRecommendations(data.coaching_recommendations || []);
      }
    } catch (error) {
      if (!signal.aborted) {
        progressStatus.textContent = error.message;
        retryReport.hidden = false;
      }
    }
  }

  viewProgress.addEventListener('click', () => loadMasteryReport());
  returnDiagnostic.addEventListener('click', showDiagnostic);
  retryReport.addEventListener('click', () => loadMasteryReport());

  startButton.addEventListener('click', async () => {
    if (startButton.disabled) return;
    const requestedModule = moduleKey(moduleSelect.value);
    if (sessionId && !window.confirm(`Start a new ${moduleName(requestedModule)} diagnostic? Your current ${moduleName(sessionModule)} session, plan and practice progress will be replaced.`)) return;
    startButton.disabled = true;
    startButton.textContent = 'Starting...';
    status.textContent = 'Creating diagnostic session...';

    try {
      const response = await fetch(
        `${API_BASE}/api/cn-knowledge-tracing/sessions`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            module: requestedModule
          })
        }
      );

      const data = await response.json();
      if (!response.ok) {
        throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not start session.');
      }

      if (!data.session_id || !data.questions?.length) {
        throw new Error('No diagnostic questions are available.');
      }

      sessionController?.abort();
      sessionController = new AbortController();
      sessionId = data.session_id;
      sessionModule = requestedModule;
      questions = data.questions;
      currentIndex = 0;
      orderedIndex = null;
      answerUnconfirmed = false;
      acceptedQuestions.clear();
      questionDrafts.clear();
      document.getElementById('cn-mastery-disclosure').open = requestedModule !== null;
      practice.reset();
      planner.reset();
      clearMasteryReport();
      dismissTextbookStudyDraft(true);
      resumeButton.hidden = false;
      resumeButton.textContent = `Resume ${moduleName(sessionModule)} session`;

      const idleMinutes = data.idle_timeout_seconds / 60;
      status.textContent = `Started the ${moduleName(sessionModule)} diagnostic.` +
        (Number.isFinite(idleMinutes) ? ` It expires after ${Number(idleMinutes.toFixed(1))} minutes of inactivity.` : '') +
        ' Mastery and practice are kept only in this session.';

      renderQuestion();
      showDiagnostic();
    } catch (error) {
      status.textContent = `Error: ${error.message}${sessionId ? ' Your displayed progress has been kept.' : ''}`;
    } finally {
      startButton.disabled = false;
      startButton.textContent = sessionId ? 'Start a new diagnostic' : 'Start diagnostic session';
    }
  });

  submitButton.addEventListener('click', async () => {
    if (!sessionId || !questions.length || submitButton.disabled) return;

    if (answered) {
      return nextOrderedQuestion();
    }

    if (!selectedOption) return;

    submitButton.disabled = true;
    answerUnconfirmed = true;
    updateQuestionMeta();
    const optionInputs = optionsContainer.querySelectorAll('input');
    optionInputs.forEach(radio => { radio.disabled = true; });
    const { signal } = sessionController;

    try {
      const response = await fetch(
        `${API_BASE}/api/cn-knowledge-tracing/answer`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            session_id: sessionId,
            question_id: questions[currentIndex].question_id,
            selected_option: selectedOption,
            retry_token: retryToken
          })
        }
      );

      const data = await response.json();
      if (signal.aborted) return;

      if (!response.ok) {
        if (response.status === 404) { expireDiagnostic(); return; }
        if (response.status === 422) {
          answerUnconfirmed = false;
          optionInputs.forEach(radio => { radio.disabled = false; });
          updateQuestionMeta();
        }
        throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not submit answer.');
      }

      answered = true;
      answerUnconfirmed = false;
      const acceptedId = questions[currentIndex].question_id;
      acceptedQuestions.add(acceptedId);
      questionDrafts.delete(acceptedId);
      const reportWasOpen = !masteryContainer.hidden;
      clearMasteryReport();
      planner.observe(data.evidence_revision);

      feedback.textContent =
        `${data.correct ? 'Correct!' : 'Incorrect.'} ` +
        `Correct answer: ${data.correct_option}. ` +
        `${data.explanation}`;
      updateQuestionMeta();

      submitButton.textContent =
        acceptedQuestions.size === questions.length ? 'Continue to learning progress' :
          orderedIndex !== null ? 'Resume diagnostic in order' : 'Next question';

      submitButton.disabled = false;
      if (reportWasOpen) await loadMasteryReport(false);
    } catch (error) {
      if (signal.aborted) return;
      feedback.textContent = `${error.message} Retry to recover feedback for the same choice.`;
      submitButton.disabled = false;
    }
  });
}

/**
 * EduPulse AI ? Interactive Web Application Logic
 * Clean ES6+ ? Real-time Data Visualization ? Socratic Coach Preview
 */

const API_BASE = window.location.origin;
const CN_EXPIRED_MESSAGE = 'This diagnostic session expired or is unavailable. Start a new session to continue. Previous progress cannot be restored.';

// State management
const state = {
  activeTab: 'overview',
  overviewData: null,
  charts: {},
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

  // Re-trigger layout adjustments for charts if needed
  if (tabId === 'overview' && state.overviewData) {
    Object.values(state.charts).forEach(c => c && c.resize && c.resize());
  }
}

/* ==========================================================================
   Tab 1: Overview & Analytics
   ========================================================================== */
async function initOverview() {
  try {
    const res = await fetch(`${API_BASE}/api/overview`);
    if (!res.ok) throw new Error('Failed to load overview data');
    const data = await res.json();
    state.overviewData = data;

    renderOverviewKPIs(data);
    renderComparativeGrid(data.comparative);
    renderCharts(data);
  } catch (err) {
    console.error('Error initializing overview:', err);
  }
}

function renderOverviewKPIs(data) {
  const totalElem = document.getElementById('val-total-enrolments');
  const riskRateElem = document.getElementById('val-at-risk-rate');
  const riskCountElem = document.getElementById('val-at-risk-count');
  const onTrackRateElem = document.getElementById('val-on-track-rate');
  const onTrackCountElem = document.getElementById('val-on-track-count');

  if (totalElem) totalElem.textContent = data.total_enrolments.toLocaleString();
  if (riskRateElem) riskRateElem.textContent = `${data.at_risk_prevalence}%`;
  if (riskCountElem) {
    riskCountElem.textContent = `${data.at_risk_count.toLocaleString()} enrolments (Fail: ${data.outcomes.Fail?.toLocaleString()} + Withdrawn: ${data.outcomes.Withdrawn?.toLocaleString()})`;
  }
  if (onTrackRateElem) {
    const onTrackRate = (100 - data.at_risk_prevalence).toFixed(1);
    onTrackRateElem.textContent = `${onTrackRate}%`;
  }
  if (onTrackCountElem) {
    onTrackCountElem.textContent = `${data.on_track_count.toLocaleString()} enrolments (Pass: ${data.outcomes.Pass?.toLocaleString()} + Distinction: ${data.outcomes.Distinction?.toLocaleString()})`;
  }
}

function renderComparativeGrid(comp) {
  const container = document.getElementById('comparative-metrics-grid');
  if (!container || !comp) return;

  const metrics = [
    { label: 'Avg VLE Clicks', key: 'vle_clicks_total', unit: '' },
    { label: 'Mean Recorded VLE Days', key: 'vle_active_days', unit: ' days' },
    { label: 'Mean Recorded Score', key: 'mean_score', unit: ' / 100' },
    { label: 'Mean Submission Rate', key: 'submission_rate', unit: '%' },
    { label: 'Mean Days Since VLE Record', key: 'days_since_activity', unit: ' days' },
    { label: 'Mean Late Submission Rate', key: 'late_submission_rate', unit: '%' }
  ];

  container.innerHTML = metrics.map(m => {
    const val = comp[m.key] || { safe: 0, risk: 0 };
    return `
      <div class="comp-metric-box">
        <span class="comp-metric-label">${m.label}</span>
        <div class="comp-metric-bars">
          <div class="comp-bar-row">
            <span class="comp-bar-tag safe">Safe</span>
            <span class="comp-bar-val safe-color">${val.safe}${m.unit}</span>
          </div>
          <div class="comp-bar-row">
            <span class="comp-bar-tag risk">At-Risk</span>
            <span class="comp-bar-val risk-color">${val.risk}${m.unit}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function renderCharts(data) {
  Chart.defaults.animation = false;
  const theme = getComputedStyle(document.documentElement);
  const tone = token => theme.getPropertyValue(token).trim();
  const chartText = tone("--text-muted");
  const chartGrid = tone("--border-glass");
  // Chart 1: Outcomes Donut
  const ctxOutcomes = document.getElementById('chart-outcomes');
  if (ctxOutcomes) {
    const outcomes = data.outcomes || {};
    state.charts.outcomes = new Chart(ctxOutcomes, {
      type: 'doughnut',
      data: {
        labels: ['Pass', 'Fail', 'Withdrawn', 'Distinction'],
        datasets: [{
          data: [
            outcomes.Pass || 0,
            outcomes.Fail || 0,
            outcomes.Withdrawn || 0,
            outcomes.Distinction || 0
          ],
          backgroundColor: [tone("--accent-emerald"), tone("--accent-rose"), tone("--accent-amber"), tone("--brand-blue")],
          borderColor: tone("--bg-card"),
          borderWidth: 2,
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: chartText, font: { family: 'Plus Jakarta Sans', size: 12 } }
          }
        },
        cutout: '68%'
      }
    });
  }

  // Chart 2: Module Risk Rate
  const ctxModules = document.getElementById('chart-modules');
  if (ctxModules) {
    const mods = data.module_stats || [];
    state.charts.modules = new Chart(ctxModules, {
      type: 'bar',
      data: {
        labels: mods.map(m => `Mod ${m.module}`),
        datasets: [{
          label: 'Risk Rate (%)',
          data: mods.map(m => m.risk_rate),
          backgroundColor: mods.map(m => m.risk_rate > 50 ? tone("--accent-rose") : tone("--brand-blue")),
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            beginAtZero: true,
            max: 70,
            grid: { color: chartGrid },
            ticks: { color: chartText, callback: val => `${val}%` }
          },
          x: {
            grid: { display: false },
            ticks: { color: chartText }
          }
        },
        plugins: {
          legend: { display: false }
        }
      }
    });
  }

  // Chart 3: Education Level Risk
  const ctxEdu = document.getElementById('chart-education');
  if (ctxEdu) {
    const edu = data.demographics?.education || [];
    state.charts.education = new Chart(ctxEdu, {
      type: 'bar',
      data: {
        labels: edu.map(e => e.category),
        datasets: [{
          label: 'At-Risk Rate (%)',
          data: edu.map(e => e.risk_rate),
          backgroundColor: tone("--brand-blue"),
          borderRadius: 6
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            beginAtZero: true,
            max: 70,
            grid: { color: chartGrid },
            ticks: { color: chartText, callback: val => `${val}%` }
          },
          y: {
            grid: { display: false },
            ticks: { color: chartText }
          }
        },
        plugins: {
          legend: { display: false }
        }
      }
    });
  }

  // Chart 4: VLE Engagement comparison
  const ctxEng = document.getElementById('chart-engagement');
  if (ctxEng) {
    const comp = data.comparative || {};
    state.charts.engagement = new Chart(ctxEng, {
      type: 'bar',
      data: {
        labels: ['Total Clicks', 'Active Days ? 20', 'Submission %'],
        datasets: [
          {
            label: 'Safe Cohort',
            data: [
              comp.vle_clicks_total?.safe || 0,
              (comp.vle_active_days?.safe || 0) * 20,
              comp.submission_rate?.safe || 0
            ],
            backgroundColor: tone("--accent-emerald"),
            borderRadius: 6
          },
          {
            label: 'At-Risk Cohort',
            data: [
              comp.vle_clicks_total?.risk || 0,
              (comp.vle_active_days?.risk || 0) * 20,
              comp.submission_rate?.risk || 0
            ],
            backgroundColor: tone("--accent-rose"),
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            beginAtZero: true,
            grid: { color: chartGrid },
            ticks: { color: chartText }
          },
          x: {
            grid: { display: false },
            ticks: { color: chartText }
          }
        },
        plugins: {
          legend: {
            position: 'top',
            labels: { color: chartText }
          }
        }
      }
    });
  }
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
  const applyBtn = document.getElementById('btn-apply-filters');
  const resetBtn = document.getElementById('btn-reset-filters');
  const prevBtn = document.getElementById('btn-prev-page');
  const nextBtn = document.getElementById('btn-next-page');

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      clearTimeout(state.searchDebounceTimer);
      state.searchDebounceTimer = setTimeout(() => {
        state.filters.search = e.target.value.trim();
        state.studentsPage = 1;
        loadStudents();
      }, 350);
    });
  }

  if (applyBtn) {
    applyBtn.addEventListener('click', () => {
      state.filters.module = moduleSelect.value;
      state.filters.presentation = presSelect.value;
      state.filters.risk = riskSelect.value;
      state.filters.sortBy = sortSelect.value;
      state.studentsPage = 1;
      loadStudents();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      searchInput.value = '';
      moduleSelect.value = 'all';
      presSelect.value = 'all';
      riskSelect.value = 'all';
      sortSelect.value = 'id_student';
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

async function loadStudents() {
  const tbody = document.getElementById('students-table-body');
  const pageIndicator = document.getElementById('page-indicator');
  const paginationInfo = document.getElementById('pagination-info-text');
  const prevBtn = document.getElementById('btn-prev-page');
  const nextBtn = document.getElementById('btn-next-page');

  if (tbody) {
    tbody.innerHTML = `<tr><td colspan="11" class="loading-cell">Loading student cohort records...</td></tr>`;
  }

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

    const res = await fetch(`${API_BASE}/api/students?${params.toString()}`);
    if (!res.ok) throw new Error(res.status === 503
      ? 'Individual enrolment data is disabled or unavailable on this instance.'
      : 'Error loading student data. Please try again.');
    const data = await res.json();

    renderStudentsTable(data.students);

    // Update pagination
    if (pageIndicator) pageIndicator.textContent = `Page ${data.page} of ${data.total_pages}`;
    if (paginationInfo) {
      const start = (data.page - 1) * data.limit + 1;
      const end = Math.min(data.page * data.limit, data.total);
      paginationInfo.textContent = `Showing ${start.toLocaleString()}–${end.toLocaleString()} of ${data.total.toLocaleString()} students`;
    }

    if (prevBtn) prevBtn.disabled = (data.page <= 1);
    if (nextBtn) nextBtn.disabled = (data.page >= data.total_pages);
  } catch (err) {
    console.error('Error loading students:', err);
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="11" class="loading-cell" role="status"></td></tr>';
      tbody.rows[0].cells[0].textContent = err.message;
    }
  }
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
    const scoreStr = (s.mean_score !== null && s.mean_score !== undefined) ? `${s.mean_score} / 100` : '<span style="color: var(--text-muted);">No recorded score</span>';
    const inactiveStr = (s.vle_days_since_last_activity !== null && s.vle_days_since_last_activity !== undefined) ? `${s.vle_days_since_last_activity}d ago` : 'Never';
    const riskPill = `<span class="risk-pill ${isRisk ? 'at-risk' : 'safe'}">${s.final_result}</span>`;

    return `
      <tr>
        <td>
          <button type="button" class="student-id-link" data-enrolment-index="${index}">#${s.id_student}</button>
        </td>
        <td><strong>${s.code_module}</strong></td>
        <td>${s.code_presentation}</td>
        <td>${s.gender} &bull; ${s.highest_education}</td>
        <td>${scoreStr}</td>
        <td><strong>${(s.vle_clicks_total || 0).toLocaleString()}</strong></td>
        <td>${s.vle_active_days || 0}d</td>
        <td>${inactiveStr}</td>
        <td>${s.n_late_submissions > 0 ? `<span style="color: var(--accent-amber); font-weight: 600;">${s.n_late_submissions} late</span>` : '0'}</td>
        <td>${riskPill}</td>
        <td>
          <button class="btn btn-outline btn-sm inspect-btn" data-enrolment-index="${index}">
            Inspect &bull; Coach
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
function initSimulator() {
  const inputs = [
    'sim-clicks',
    'sim-active-days',
    'sim-days-inactive',
    'sim-score',
    'sim-submission-rate',
    'sim-late-rate',
    'sim-prev-attempts'
  ];

  inputs.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      updateSliderDisplay(id, el.value);
      debouncedRunSimulation();
    });
  });

  const copyBtn = document.getElementById('btn-copy-sim-prompt');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      const promptText = document.getElementById('sim-coach-prompt')?.textContent || '';
      navigator.clipboard.writeText(promptText).then(() => {
        copyBtn.textContent = 'Copied!';
        setTimeout(() => copyBtn.textContent = 'Copy Message Copy Message', 2000);
      });
    });
  }

  // Initial simulation
  runSimulation();
}

function updateSliderDisplay(id, val) {
  const displayMap = {
    'sim-clicks': () => `${parseInt(val, 10).toLocaleString()}`,
    'sim-active-days': () => `${val} days`,
    'sim-days-inactive': () => `${val} days ago`,
    'sim-score': () => `${val} / 100`,
    'sim-submission-rate': () => `${Math.round(val * 100)}%`,
    'sim-late-rate': () => `${Math.round(val * 100)}%`,
    'sim-prev-attempts': () => `${val} attempts`
  };

  const target = document.getElementById(`val-${id}`);
  if (target && displayMap[id]) {
    target.textContent = displayMap[id]();
  }
}

function debouncedRunSimulation() {
  clearTimeout(state.simDebounceTimer);
  state.simDebounceTimer = setTimeout(runSimulation, 120);
}

async function runSimulation() {
  const clicks = parseFloat(document.getElementById('sim-clicks')?.value || 350);
  const activeDays = parseFloat(document.getElementById('sim-active-days')?.value || 12);
  const inactiveDays = parseFloat(document.getElementById('sim-days-inactive')?.value || 2);
  const score = parseFloat(document.getElementById('sim-score')?.value || 68);
  const subRate = parseFloat(document.getElementById('sim-submission-rate')?.value || 1.0);
  const lateRate = parseFloat(document.getElementById('sim-late-rate')?.value || 0.0);
  const prevAttempts = parseInt(document.getElementById('sim-prev-attempts')?.value || 0, 10);

  try {
    const res = await fetch(`${API_BASE}/api/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vle_clicks_total: clicks,
        vle_active_days: activeDays,
        vle_days_since_last_activity: inactiveDays,
        mean_score: score,
        assessment_submission_rate: subRate,
        late_submission_rate: lateRate,
        num_of_prev_attempts: prevAttempts
      })
    });

    if (!res.ok) throw new Error('Simulation failed');
    const data = await res.json();
    renderSimulationResults(data, { clicks, activeDays, inactiveDays, score, subRate, lateRate, prevAttempts });
  } catch (err) {
    console.error('Simulation error:', err);
  }
}

function renderSimulationResults(data, inputs) {
  const percentEl = document.getElementById('sim-risk-percent');
  const badgeEl = document.getElementById('sim-tier-badge');
  const adviceEl = document.getElementById('sim-advice-content');
  const gaugeCircle = document.getElementById('sim-gauge-circle');
  const factorsList = document.getElementById('sim-factors-list');

  const coachArchetype = document.getElementById('sim-coach-archetype');
  const coachAction = document.getElementById('sim-coach-action');
  const coachPrompt = document.getElementById('sim-coach-prompt');

  const prob = data.risk_probability;
  if (percentEl) percentEl.textContent = `${prob}%`;

  // Color mapping
  let color = 'var(--accent-emerald)';
  let badgeClass = 'badge success';
  if (prob >= 70) {
    color = 'var(--accent-rose)';
    badgeClass = 'badge danger';
  } else if (prob >= 45) {
    color = 'var(--accent-amber)';
    badgeClass = 'badge warning';
  } else if (prob >= 25) {
    color = 'var(--brand-blue)';
    badgeClass = 'badge highlight';
  }

  if (badgeEl) {
    badgeEl.textContent = data.risk_tier;
    badgeEl.className = badgeClass;
    badgeEl.style.borderColor = color;
    badgeEl.style.color = color;
  }

  if (adviceEl) adviceEl.textContent = data.advisory_recommendation;

  // Gauge animation
  if (gaugeCircle) {
    const deg = Math.round((prob / 100) * 360);
    gaugeCircle.style.background = `conic-gradient(${color} 0deg, ${color} ${deg}deg, var(--border-glass) ${deg}deg 360deg)`;
  }

  // Key factors
  if (factorsList && data.key_factors) {
    factorsList.innerHTML = data.key_factors.map(f => `
      <div class="factor-pill">
        <span class="factor-label">${f.factor}</span>
        <div class="factor-val">${f.value}</div>
      </div>
    `).join('');
  }

  // Socratic Coach dynamic responses
  if (coachArchetype && coachAction && coachPrompt) {
    if (inputs.clicks < 100 && inputs.inactiveDays > 10) {
      coachArchetype.textContent = 'Disengaged Ghosting Hazard';
      coachAction.textContent = 'Proactive advisor check-in via SMS. Verify tech connectivity and semester readiness.';
      coachPrompt.textContent = `"Hello! We noticed you haven't logged in over the last week. The upcoming Module 1 discussion is open, and we'd love to help you get back on track. What is one topic we can review together?"`;
    } else if (inputs.subRate < 0.8 || inputs.score < 50) {
      coachArchetype.textContent = 'Academic Remediation Required';
      coachAction.textContent = 'Assign guided Socratic scaffolding module for Assessment 1 core competencies.';
      coachPrompt.textContent = `"You made a great initial attempt on the assignment! Looking closely at Question 2, you were very close on the theoretical definition. How would you apply that same rule to the case study in Section B?"`;
    } else if (inputs.lateRate > 0) {
      coachArchetype.textContent = 'Time Management & Pacing Strain';
      coachAction.textContent = 'Provide 7-day milestone chunking template for next course deadline.';
      coachPrompt.textContent = `"Deadlines are moving quickly! To keep the pressure manageable for next week's submission, what time slot works best for you to complete your preliminary draft?"`;
    } else {
      coachArchetype.textContent = 'On-Track High Achiever';
      coachAction.textContent = 'Offer enrichment activities and maintain positive reinforcement.';
      coachPrompt.textContent = `"Solid cadence and strong assessment marks! Have you explored the extension exercises on the module discussion forum? Your perspective would be very valuable there!"`;
    }
  }
}

/* ==========================================================================
   Tab 4: Cutoff Diagnostics
   ========================================================================== */
async function initCutoffs() {
  try {
    const res = await fetch(`${API_BASE}/api/cutoff-diagnostics`);
    if (!res.ok) throw new Error('Failed to load cutoffs');
    const data = await res.json();

    renderCutoffTable(data.corrected?.table || []);
    renderCutoffCards(data.analysis?.comparisons || []);
  } catch (err) {
    console.error('Error initializing cutoffs:', err);
  }
}

function renderCutoffTable(rows) {
  const tbody = document.getElementById('cutoff-table-body');
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="loading-cell">Corrected cutoff diagnostics are unavailable.</td></tr>';
    return;
  }
  const percent = value => value == null ? 'Unavailable' : `${value.toFixed(2)}%`;

  tbody.innerHTML = rows.map(r => {
    const isSelected = r.cutoff_day === 28;
    const statusTag = isSelected
      ? `<span class="badge success">Selected Cutoff</span>`
      : `<span class="badge">Reference Window</span>`;

    return `
      <tr style="${isSelected ? 'background: var(--blue-tint); font-weight: 600;' : ''}">
        <td><strong>Day ${r.cutoff_day}</strong></td>
        <td>${r.eligible_enrolments.toLocaleString()}</td>
        <td>${r.presentations_with_due_assessment} / ${r.presentations_total}</td>
        <td>${percent(r.pct_eligible_with_recorded_grade)}</td>
        <td>${r.mean_recorded_grades_per_eligible?.toFixed(3) ?? 'Unavailable'}</td>
        <td>${percent(r.pct_full_log_clicks_through_cutoff)}</td>
        <td>${r.scheduled_days_remaining_median == null ? 'Unavailable' : `${r.scheduled_days_remaining_median} days (${r.scheduled_days_remaining_min}–${r.scheduled_days_remaining_max})`}</td>
        <td>${statusTag}</td>
      </tr>
    `;
  }).join('');
}

function renderCutoffCards(cards) {
  const container = document.getElementById('cutoff-cards-grid');
  if (!container) return;

  container.innerHTML = cards.map(c => {
    const isDay28 = c.day === 28;
    return `
      <div class="cutoff-card ${isDay28 ? 'active' : ''}">
        <div class="cutoff-day-number">Day ${c.day}</div>
        <span class="cutoff-status-tag" style="color: ${isDay28 ? 'var(--brand-cyan)' : 'var(--text-secondary)'};">
          ${c.verdict}
        </span>
        <div class="cutoff-comment">
          ${c.issue}
        </div>
      </div>
    `;
  }).join('');
}

/* ==========================================================================
   Tab 5: Feature Catalog
   ========================================================================== */
const featureFamilyLabels = {
  static: 'Enrolment attributes',
  registration: 'Registration & course timing',
  assessment: 'Windowed assessment',
  vle: 'VLE engagement',
};

async function initFeatures() {
  try {
    const res = await fetch(`${API_BASE}/api/features`);
    if (!res.ok) throw new Error('Failed to load features');
    const data = await res.json();

    const familyByFeature = new Map();
    for (const [family, columns] of Object.entries(data.feature_groups || {})) {
      for (const column of columns) familyByFeature.set(column, featureFamilyLabels[family] || family);
      const count = document.querySelector(`[data-family="${family}"] .family-count`);
      if (count) count.textContent = `${columns.length} ${columns.length === 1 ? 'predictor' : 'predictors'}`;
    }
    const features = (data.feature_columns || []).map(name => ({
      name,
      family: familyByFeature.get(name) || 'Uncategorised',
      description: data.feature_descriptions?.[name] || 'Description unavailable.',
    }));
    renderFeaturesList(features);

    const searchInput = document.getElementById('search-features-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase();
        const filtered = features.filter(feature =>
          [feature.name, feature.family].some(value => value.toLowerCase().includes(query)));
        renderFeaturesList(filtered);
      });
    }
  } catch (err) {
    console.error('Error initializing features:', err);
  }
}

function renderFeaturesList(features) {
  const container = document.getElementById('features-list-container');
  const countBadge = document.getElementById('features-counter-badge');
  if (!container) return;

  if (countBadge) countBadge.textContent = `${features.length} Predictors`;

  if (features.length === 0) {
    container.innerHTML = `<div style="grid-column: 1 / -1; padding: 24px; text-align: center; color: var(--text-muted);">No matching features found.</div>`;
    return;
  }

  container.replaceChildren(...features.map(feature => {
    const card = document.createElement('div');
    card.className = 'feature-item-card';
    const header = document.createElement('div');
    header.className = 'feature-item-header';
    const name = document.createElement('span');
    name.className = 'feature-name';
    name.textContent = feature.name;
    const family = document.createElement('span');
    family.className = 'feature-badge';
    family.textContent = feature.family;
    const description = document.createElement('div');
    description.className = 'feature-desc';
    description.textContent = feature.description;
    header.append(name, family);
    card.append(header, description);
    return card;
  }));
}

async function initModelEvaluation() {
  const summary = document.getElementById('model-evaluation-summary');
  const table = document.getElementById('model-evaluation-table');
  const tbody = document.getElementById('model-evaluation-rows');
  if (!summary || !table || !tbody) return;

  try {
    const response = await fetch(`${API_BASE}/api/model-evaluation`);
    if (!response.ok) throw new Error('Saved model evaluation reports are unavailable.');
    const data = await response.json();
    summary.textContent = `${data.dataset} ${data.test_presentation} holdout · ${data.test_enrolments.toLocaleString()} enrolments · Positive class ${data.positive_class}. Threshold selection used ${data.threshold_selection_presentation}.`;

    tbody.replaceChildren(...data.evaluations.map(item => {
      const row = document.createElement('tr');
      const model = document.createElement('th');
      model.scope = 'row';
      model.textContent = item.model;
      const artifact = document.createElement('code');
      artifact.textContent = item.model_artifact;
      model.append(artifact);
      row.append(model);
      for (const value of [
        `${Math.round(item.threshold * 100)}% · ${item.threshold_basis}`,
        `${(item.accuracy * 100).toFixed(2)}%`,
        item.f1.toFixed(3),
        item.roc_auc.toFixed(3),
        item.average_precision.toFixed(3),
      ]) {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.append(cell);
      }
      return row;
    }));
    table.hidden = false;
  } catch (error) {
    summary.textContent = error.message;
  }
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
    if (e.key === 'Escape') closeModal();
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
  if (titleEl) titleEl.textContent = `Student #${studentId}`;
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


function renderStudentDetail(data) {
  const s = data.student;
  const p = data.risk_profile;
  const metaTagsEl = document.getElementById('modal-meta-tags');
  const bodyEl = document.getElementById('modal-drawer-body');

  const isRisk = p.is_at_risk;
  const statusPill = `<span class="risk-pill ${isRisk ? 'at-risk' : 'safe'}">Historical outcome · ${p.final_outcome}</span>`;

  if (metaTagsEl) {
    metaTagsEl.innerHTML = `
      <span class="badge">Module ${s.code_module}</span>
      <span class="badge">${s.code_presentation}</span>
      ${statusPill}
    `;
  }

  if (!bodyEl) return;

  bodyEl.innerHTML = `
    <!-- Top Summary Grid -->
    <div>
      <h3 class="drawer-section-title">Academic & Demographic Vitals</h3>
      <div class="drawer-stat-grid">
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">Gender & Age</span>
          <div class="drawer-stat-val">${s.gender === 'F' ? 'Female' : 'Male'} &bull; ${s.age_band}</div>
        </div>
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">Highest Education</span>
          <div class="drawer-stat-val">${s.highest_education}</div>
        </div>
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">IMD Deprivation</span>
          <div class="drawer-stat-val">${s.imd_band || 'Not Reported'}</div>
        </div>
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">Studied Credits</span>
          <div class="drawer-stat-val">${s.studied_credits} credits</div>
        </div>
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">Prior Course Attempts</span>
          <div class="drawer-stat-val">${s.num_of_prev_attempts} attempt(s)</div>
        </div>
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">Registration Timing</span>
          <div class="drawer-stat-val">${s.registration_days_before_start}d before start</div>
        </div>
      </div>
    </div>

    <!-- Day 28 Assessment Snapshot -->
    <div>
      <h3 class="drawer-section-title">Assessment Performance (Day &le; 28)</h3>
      <div class="drawer-stat-grid">
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">Assessments Due / Graded</span>
          <div class="drawer-stat-val">${s.n_assessments_due || 0} due &bull; ${s.n_assessments_graded || 0} graded</div>
        </div>
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">Mean Recorded Coursework Score</span>
          <div class="drawer-stat-val" style="color: ${s.mean_score != null && s.mean_score < 40 ? 'var(--accent-rose)' : 'var(--brand-cyan)'};">
            ${s.mean_score != null ? `${s.mean_score} / 100` : (s.n_assessments_due === 0 ? 'None due' : 'No recorded score')}
          </div>
        </div>
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">Late Submissions</span>
          <div class="drawer-stat-val" style="color: ${s.n_late_submissions > 0 ? 'var(--accent-amber)' : 'inherit'};">
            ${s.n_late_submissions || 0} late
          </div>
        </div>
      </div>
    </div>

    <!-- VLE Learning Platform Activity -->
    <div>
      <h3 class="drawer-section-title">VLE Platform Activity & Velocity</h3>
      <div class="drawer-stat-grid">
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">Total Clicks</span>
          <div class="drawer-stat-val">${(s.vle_clicks_total || 0).toLocaleString()} clicks</div>
        </div>
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">Recorded VLE Days (incl. pre-course)</span>
          <div class="drawer-stat-val">${s.vle_active_days || 0} days</div>
        </div>
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">Days Since Last VLE Record</span>
          <div class="drawer-stat-val">${s.vle_days_since_last_activity != null ? `${s.vle_days_since_last_activity} days` : 'No VLE record by cutoff'}</div>
        </div>
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">Pre-Course Clicks</span>
          <div class="drawer-stat-val">${s.vle_clicks_precourse || 0} clicks</div>
        </div>
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">Forum Interactions</span>
          <div class="drawer-stat-val">${s.vle_clicks_forum || 0} clicks</div>
        </div>
        <div class="drawer-stat-item">
          <span class="drawer-stat-label">Content Resource Views</span>
          <div class="drawer-stat-val">${s.vle_clicks_content || 0} clicks</div>
        </div>
      </div>
    </div>

    <!-- Risk Drivers & Positive Signals -->
    <div>
      <h3 class="drawer-section-title">Rule-based signals at day 28</h3>
      ${p.risk_drivers.length > 0 ? `
        <div style="margin-bottom: 12px;">
          <span style="font-size: 11px; text-transform: uppercase; color: var(--accent-rose); font-weight: 700; letter-spacing: 0.5px;">Key Risk Drivers:</span>
          ${p.risk_drivers.map(d => `
            <div class="driver-item risk">
              <span>⚠️</span>
              <div>
                <strong>${d.factor}:</strong> ${d.detail}
              </div>
            </div>
          `).join('')}
        </div>
      ` : '<p style="font-size: 13px; color: var(--text-secondary); margin-bottom: 8px;">No major negative risk anomalies detected at cutoff day 28.</p>'}

      ${p.protective_factors.length > 0 ? `
        <div>
          <span style="font-size: 11px; text-transform: uppercase; color: var(--accent-emerald); font-weight: 700; letter-spacing: 0.5px;">Protective Signals:</span>
          ${p.protective_factors.map(pf => `
            <div class="driver-item safe">
              <span>OK</span>
              <div>
                <strong>${pf.factor}:</strong> ${pf.detail}
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}
    </div>

  `;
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
    name.textContent = filename;

    const pageLabel = document.createElement('span');
    pageLabel.className = 'rag-source-page';
    pageLabel.textContent = page === null ? 'PDF page unavailable' : 'PDF page ' + page;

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
}

function openTextbookStudyPrompt(prompt) {
  const questionInput = document.getElementById('rag-question');
  const subjectSelect = document.getElementById('rag-subject');
  const previous = textbookStudyDraft ?? { question: questionInput.value, subject: subjectSelect.value };

  switchTab('textbook');
  subjectSelect.value = 'Computer Networks';
  questionInput.value = prompt;
  questionInput.dispatchEvent(new Event('input'));
  textbookStudyDraft = previous;
  document.getElementById('rag-study-draft').hidden = false;
  questionInput.focus();
  questionInput.setSelectionRange(0, 0);
  questionInput.scrollTop = 0;
}

function initTextbookAI() {
  const form = document.getElementById('rag-form');
  if (!form) return;

  const askButton = document.getElementById('rag-ask-btn');
  const questionInput = document.getElementById('rag-question');
  const questionError = document.getElementById('rag-question-error');
  const subjectSelect = document.getElementById('rag-subject');
  const status = document.getElementById('rag-status');
  const citationStatus = document.getElementById('rag-citation-status');
  const submitted = document.getElementById('rag-submitted');
  const submittedQuestion = document.getElementById('rag-submitted-question');
  const submittedSubject = document.getElementById('rag-submitted-subject');
  const answerElement = document.getElementById('rag-answer');
  const references = document.getElementById('rag-references');
  const sources = document.getElementById('rag-sources');
  const copyButton = document.getElementById('rag-copy-btn');
  const copyStatus = document.getElementById('rag-copy-status');
  let currentAnswer = '';

  const updateStatus = (state, message) => {
    status.dataset.state = state;
    status.textContent = message;
  };

  questionInput.addEventListener('input', () => {
    questionError.hidden = true;
    questionInput.removeAttribute('aria-invalid');
    dismissTextbookStudyDraft();
  });

  subjectSelect.addEventListener('change', () => dismissTextbookStudyDraft());
  document.getElementById('rag-cancel-study-draft')?.addEventListener('click', () => {
    dismissTextbookStudyDraft(true);
    questionInput.focus();
  });

  questionInput.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (!askButton.disabled) form.requestSubmit();
    }
  });

  copyButton.addEventListener('click', async () => {
    if (!currentAnswer) return;
    const answerToCopy = currentAnswer;
    let message;
    try {
      await navigator.clipboard.writeText(answerToCopy);
      message = 'Answer copied.';
    } catch {
      message = 'Select the answer text to copy it.';
    }
    if (answerToCopy === currentAnswer) {
      copyStatus.hidden = false;
      copyStatus.textContent = message;
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (askButton.disabled) return;

    const question = questionInput.value.trim();
    const subject = subjectSelect.value;
    if (!question) {
      questionError.hidden = false;
      questionInput.setAttribute('aria-invalid', 'true');
      questionInput.focus();
      return;
    }

    dismissTextbookStudyDraft();
    currentAnswer = '';
    askButton.disabled = true;
    askButton.textContent = 'Finding an answer?';
    answerElement.hidden = true;
    answerElement.replaceChildren();
    references.hidden = true;
    sources.replaceChildren();
    copyButton.hidden = true;
    copyStatus.hidden = true;
    copyStatus.textContent = '';
    submittedSubject.textContent = subject;
    submittedQuestion.textContent = question;
    submitted.hidden = false;
    updateStatus('loading', 'Searching the textbook and preparing your answer?');
    renderTextbookCitationStatus(citationStatus);

    if (window.matchMedia?.('(max-width: 760px)')?.matches) {
      status.closest('.rag-reader')?.scrollIntoView({ block: 'start' });
    }

    try {
      const response = await fetch(API_BASE + '/api/rag/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, subject, top_k: 5 }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const detail = typeof data?.detail === 'string' ? data.detail : 'Textbook AI could not complete the request.';
        throw new Error(detail);
      }
      if (typeof data?.answer !== 'string' || !data.answer.trim()) {
        throw new Error('No answer was returned. Please try again.');
      }

      currentAnswer = data.answer.trim();
      renderTextbookAnswer(answerElement, currentAnswer);
      answerElement.hidden = false;
      copyButton.hidden = false;
      references.hidden = renderTextbookReferences(sources, data.sources) === 0;
      renderTextbookCitationStatus(citationStatus, data);

      const legacyMode = data.fallback
        ? (data.provider === 'OpenRouter (Backup)' ? 'backup' : 'retrieval_only')
        : 'primary';
      switch (data.generation_mode ?? legacyMode) {
        case 'backup':
          updateStatus('backup', 'Generated with OpenRouter, the backup provider.');
          break;
        case 'retrieval_only':
          updateStatus('retrieval_only', data.grounding_status === 'insufficient_sources'
            ? (references.hidden
              ? 'No usable passages were available in the selected sources.'
              : 'The retrieved passages do not cover the full question.')
            : 'Answer generation is unavailable. Showing retrieved passages.');
          break;
        default:
          updateStatus('primary', 'Generated with ' + (data.provider || 'Textbook AI') + '.');
      }
    } catch (error) {
      updateStatus('error', error instanceof TypeError
        ? 'Could not reach Textbook AI. Please try again.'
        : error.message);
    } finally {
      askButton.disabled = false;
      askButton.textContent = 'Ask Textbook AI';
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
      title.focus();
    },
    reset,
  };
}

function initStudyPlanner(getSessionId, focusAssessment, openPractice) {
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
  const labels = { study: 'Targeted study', assessment: 'Assessment', reinforcement: 'Self-check practice' };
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
      meta.textContent = `${labels[activity.kind]} · Module ${activity.module} · ${activity.minutes} min`;
      const reason = document.createElement('p');
      reason.textContent = activity.reason;
      item.append(title, meta, reason);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-outline';
      if (activity.prompt) {
        button.textContent = activity.kind === 'reinforcement' ? 'Practice with Textbook AI' : 'Study with Textbook AI';
        button.setAttribute('aria-label', `${button.textContent}: ${activity.concept_name}`);
        button.addEventListener('click', () => openTextbookStudyPrompt(activity.prompt));
        if (activity.in_session_scope) item.append(practiceLaunchButton(activity, openPractice),
          practiceLaunchButton(activity, openPractice, true));
      } else {
        const action = document.createElement('p');
        action.textContent = activity.action;
        item.appendChild(action);
        button.textContent = activity.in_session_scope ? 'Return to diagnostic' : 'Go to module selector';
        button.addEventListener('click', () => focusAssessment(activity.in_session_scope));
      }
      item.appendChild(button);
      activities.appendChild(item);
    }
    for (const step of plan.deferred) {
      const item = document.createElement('li');
      item.textContent = `${step.concept_name} · Module ${step.module}. ${step.reason}`;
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
  const viewProgress = document.getElementById('cn-view-progress');
  const coaching = document.getElementById('cn-coaching');
  const coachingList = document.getElementById('cn-coaching-list');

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
  let sessionController;
  let masteryController;
  const availableModules = new Map();
  const currentSession = () => sessionId;
  const practice = initCNPractice(currentSession);
  const planner = initStudyPlanner(
    currentSession,
    inScope => (inScope ? progress : moduleSelect).focus(),
    practice.open,
  );

  function showModuleCount() {
    const module = availableModules.get(Number(moduleSelect.value));
    if (module) {
      const count = module.question_count;
      moduleCount.textContent = `${count} draft ${count === 1 ? 'question' : 'questions'} in this module.`;
    }
  }

  async function loadModules() {
    try {
      const response = await fetch(`${API_BASE}/api/cn-knowledge-tracing/modules`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not load diagnostic modules.');

      for (const module of data.modules) availableModules.set(module.module, module);
      const options = Array.from(moduleSelect.options);
      for (const option of options) {
        option.disabled = !availableModules.has(Number(option.value));
      }
      const firstAvailable = options.find(option => !option.disabled);
      if (!firstAvailable) {
        moduleCount.textContent = 'No diagnostic modules are available.';
        return;
      }
      moduleSelect.value = firstAvailable.value;
      moduleSelect.disabled = false;
      startButton.disabled = false;
      showModuleCount();
    } catch (error) {
      moduleCount.textContent = error.message;
    }
  }

  moduleSelect.addEventListener('change', showModuleCount);
  resumeButton.addEventListener('click', () => {
    if (!sessionId) return;
    const practicePanel = document.getElementById('cn-practice');
    const planResult = document.getElementById('cn-plan-result');
    if (!masteryContainer.hidden && !practicePanel.hidden) document.getElementById('cn-practice-title').focus();
    else if (!masteryContainer.hidden && !planResult.hidden) document.getElementById('cn-study-plan-title').focus();
    else if (!masteryContainer.hidden) masteryTitle.focus();
    else progress.focus();
  });
  loadModules();

  function renderQuestion() {
    const item = questions[currentIndex];

    selectedOption = null;
    answered = false;

    progress.textContent =
      `Question ${currentIndex + 1} of ${questions.length}`;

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

      radio.addEventListener('change', () => {
        selectedOption = key;
        submitButton.disabled = false;
      });

      const text = document.createElement('span');
      text.textContent = `${key}. ${value}`;

      label.append(radio, text);
      optionsContainer.appendChild(label);
    });

    submitButton.disabled = true;
    submitButton.textContent = 'Submit Answer';
  }

  function clearMasteryReport(keepOpen = false) {
    masteryController?.abort();
    masteryContainer.hidden = !keepOpen;
    coaching.hidden = true;
    coachingList.replaceChildren();
    masteryReport.replaceChildren();
    prerequisiteReport.replaceChildren();
  }

  function renderCoachingRecommendations(steps) {
    const labels = { study: 'Study', assessment: 'Assessment', reinforcement: 'Practice' };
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
      } else if (step.prompt) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-outline';
        button.textContent = 'Study with Textbook AI';
        button.setAttribute('aria-label', `Study ${step.concept_name} with Textbook AI`);
        button.addEventListener('click', () => openTextbookStudyPrompt(step.prompt));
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
    masteryController?.abort();
    masteryController = new AbortController();
    const { signal } = masteryController;
    try {
      const response = await fetch(
        `${API_BASE}/api/cn-knowledge-tracing/sessions/${sessionId}/mastery`,
        { signal }
      );

      if (!response.ok) {
        throw new Error(response.status === 404 ? CN_EXPIRED_MESSAGE : 'Could not load mastery report.');
      }

      const data = await response.json();
      if (signal.aborted) return;
      planner.observe(data.evidence_revision);
      masteryReport.replaceChildren();

      (data.mastery_report || []).forEach(item => {
        const row = document.createElement('div');
        row.className = 'cn-mastery-row';

        const name = document.createElement('span');
        name.textContent = item.concept_name;

        const value = document.createElement('strong');
        value.textContent = item.questions_attempted === 0
          ? 'Not assessed'
          : `${item.mastery_percentage}% estimated mastery`;

        const attempts = document.createElement('small');
        attempts.textContent = `Questions attempted: ${item.questions_attempted}`;

        row.append(name, value, attempts);
        masteryReport.appendChild(row);
      });

      prerequisiteReport.replaceChildren();

      (data.prerequisite_report || []).forEach(item => {
        const row = document.createElement('div');
        row.className = 'cn-prerequisite-row';

        const name = document.createElement('strong');
        name.textContent = item.concept_name;

        const readiness = document.createElement('span');
        readiness.className = 'cn-prerequisite-status';
        readiness.textContent = `Readiness: ${item.readiness}`;

        const recommendation = document.createElement('p');
        recommendation.textContent = item.recommendation;

        row.append(name, readiness, recommendation);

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

      renderCoachingRecommendations(data.coaching_recommendations || []);
      masteryContainer.hidden = false;
      if (focus) masteryTitle.focus();
    } catch (error) {
      if (!signal.aborted) status.textContent = `Mastery report error: ${error.message}`;
    }
  }

  viewProgress.addEventListener('click', () => loadMasteryReport());

  startButton.addEventListener('click', async () => {
    if (startButton.disabled) return;
    const requestedModule = Number(moduleSelect.value);
    if (sessionId && !window.confirm(`Start a new Module ${requestedModule} diagnostic? Your current Module ${sessionModule} session, plan and practice progress will be replaced.`)) return;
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
      practice.reset();
      planner.reset();
      clearMasteryReport();
      dismissTextbookStudyDraft(true);
      resumeButton.hidden = false;
      resumeButton.textContent = `Resume Module ${sessionModule} session`;

      status.textContent =
        'Diagnostic session started. Mastery estimates and practice are saved only for this session.';

      questionContainer.hidden = false;
      renderQuestion();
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
      currentIndex++;

      if (currentIndex >= questions.length) {
        questionContainer.hidden = true;
        submitButton.disabled = true;
        status.textContent = 'All diagnostic questions completed.';
        await loadMasteryReport();
        return;
      }

      renderQuestion();
      return;
    }

    if (!selectedOption) return;

    submitButton.disabled = true;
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
            selected_option: selectedOption
          })
        }
      );

      const data = await response.json();
      if (signal.aborted) return;

      if (!response.ok) {
        if (response.status === 404) throw new Error(CN_EXPIRED_MESSAGE);
        throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not submit answer.');
      }

      answered = true;
      const reportWasOpen = !masteryContainer.hidden;
      clearMasteryReport(reportWasOpen);
      planner.observe(data.evidence_revision);

      feedback.textContent =
        `${data.correct ? 'Correct!' : 'Incorrect.'} ` +
        `Correct answer: ${data.correct_option}. ` +
        `${data.explanation} ` +
        `Updated concept mastery: ${data.mastery_percentage}%.`;

      submitButton.textContent =
        currentIndex === questions.length - 1
          ? 'View Mastery Report'
          : 'Next Question';

      submitButton.disabled = false;
      if (reportWasOpen) await loadMasteryReport(false);
    } catch (error) {
      if (signal.aborted) return;
      optionInputs.forEach(radio => { radio.disabled = false; });
      feedback.textContent = `Error: ${error.message}`;
      submitButton.disabled = false;
    }
  });
}

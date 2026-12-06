(() => {
  if (window.__reentryAiInjected) return;
  window.__reentryAiInjected = true;

  /**
   * Modular Platform Adapters:
   * Reads only the currently visible job listing DOM on user-visited pages.
   * Never performs automated scraping, pagination, or auto-submission.
   */
  const PLATFORM_ADAPTERS = [
    {
      name: 'LinkedIn Jobs',
      matches: (host) => host.includes('linkedin.com'),
      extract: () => {
        const titleEl =
          document.querySelector('.job-details-jobs-unified-top-card__job-title h1') ||
          document.querySelector('.jobs-unified-top-card__job-title') ||
          document.querySelector('h1.t-24');
        const companyEl =
          document.querySelector('.job-details-jobs-unified-top-card__company-name a') ||
          document.querySelector('.job-details-jobs-unified-top-card__company-name') ||
          document.querySelector('.jobs-unified-top-card__company-name');
        const locationEl =
          document.querySelector('.job-details-jobs-unified-top-card__primary-description-container') ||
          document.querySelector('.jobs-unified-top-card__bullet');
        const descEl =
          document.querySelector('#job-details') ||
          document.querySelector('.jobs-description-content__text') ||
          document.querySelector('.jobs-description__content');

        return {
          platform: 'LinkedIn Jobs',
          jobTitle: titleEl ? titleEl.textContent.trim() : '',
          companyName: companyEl ? companyEl.textContent.trim() : '',
          location: locationEl ? locationEl.textContent.trim().slice(0, 80) : '',
          rawJobText: descEl ? descEl.innerText.trim() : '',
          applicationUrl: window.location.href,
        };
      },
    },
    {
      name: 'Naukri.com',
      matches: (host) => host.includes('naukri.com'),
      extract: () => {
        const titleEl =
          document.querySelector('h1.styles_jd-header-title__rZwM1') ||
          document.querySelector('.jd-header-title') ||
          document.querySelector('h1');
        const companyEl =
          document.querySelector('.styles_jd-header-comp-name__MvqAI a') ||
          document.querySelector('.jd-header-comp-name a') ||
          document.querySelector('.comp-name');
        const locationEl =
          document.querySelector('.styles_jhc__location__W_pVs') ||
          document.querySelector('.location');
        const descEl =
          document.querySelector('.styles_JDC__dang-inner-html__h0K4t') ||
          document.querySelector('.job-desc') ||
          document.querySelector('section.styles_job-desc-container__txpYf');

        return {
          platform: 'Naukri.com',
          jobTitle: titleEl ? titleEl.textContent.trim() : '',
          companyName: companyEl ? companyEl.textContent.trim() : '',
          location: locationEl ? locationEl.textContent.trim().slice(0, 80) : '',
          rawJobText: descEl ? descEl.innerText.trim() : '',
          applicationUrl: window.location.href,
        };
      },
    },
    {
      name: 'Indeed',
      matches: (host) => host.includes('indeed.com'),
      extract: () => {
        const titleEl =
          document.querySelector('h1.jobsearch-JobInfoHeader-title') ||
          document.querySelector('[data-testid="jobsearch-JobInfoHeader-title"]') ||
          document.querySelector('h1');
        const companyEl =
          document.querySelector('[data-testid="inlineHeader-companyName"]') ||
          document.querySelector('[data-company-name="true"]');
        const locationEl =
          document.querySelector('[data-testid="inlineHeader-companyLocation"]') ||
          document.querySelector('[data-testid="job-location"]');
        const descEl =
          document.querySelector('#jobDescriptionText') ||
          document.querySelector('.jobsearch-jobDescriptionText');

        return {
          platform: 'Indeed',
          jobTitle: titleEl ? titleEl.textContent.trim() : '',
          companyName: companyEl ? companyEl.textContent.trim() : '',
          location: locationEl ? locationEl.textContent.trim().slice(0, 80) : '',
          rawJobText: descEl ? descEl.innerText.trim() : '',
          applicationUrl: window.location.href,
        };
      },
    },
  ];

  function extractVisibleJob() {
    const host = window.location.hostname.toLowerCase();
    const adapter = PLATFORM_ADAPTERS.find((a) => a.matches(host));
    if (adapter) {
      return adapter.extract();
    }
    const h1 = document.querySelector('h1');
    return {
      platform: host || 'Job Portal',
      jobTitle: h1 ? h1.textContent.trim() : document.title,
      companyName: '',
      location: '',
      rawJobText: document.body ? document.body.innerText.slice(0, 12000).trim() : '',
      applicationUrl: window.location.href,
    };
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (typeof text === 'string') node.textContent = text;
    return node;
  }

  function safeExternalUrl(url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      // ignore invalid
    }
    return '';
  }

  // Build floating launcher button and collapsible Matchability Drawer (safe DOM APIs only)
  const launcher = el('button', 'reentry-launcher-btn', 'ReEntry AI Match');
  launcher.type = 'button';
  launcher.setAttribute('aria-label', 'Open ReEntry AI Job Matchability Sidebar');

  const drawer = el('aside', 'reentry-drawer reentry-hidden');
  drawer.setAttribute('aria-label', 'ReEntry AI Job Matchability Dashboard');

  const header = el('div', 'reentry-drawer-header');
  const brandTitle = el('span', 'reentry-brand', 'ReEntry AI');
  const closeBtn = el('button', 'reentry-close-btn', 'Close');
  closeBtn.type = 'button';
  header.appendChild(brandTitle);
  header.appendChild(closeBtn);

  const body = el('div', 'reentry-drawer-body');
  const footer = el('div', 'reentry-drawer-footer');
  const disclaimer = el(
    'p',
    'reentry-footnote',
    'Competency-first evaluation. Career gaps are never penalized. ReEntry AI never auto-submits applications.'
  );
  footer.appendChild(disclaimer);

  drawer.appendChild(header);
  drawer.appendChild(body);
  drawer.appendChild(footer);

  document.body.appendChild(launcher);
  document.body.appendChild(drawer);

  function setDrawerOpen(open) {
    if (open) {
      drawer.classList.remove('reentry-hidden');
    } else {
      drawer.classList.add('reentry-hidden');
    }
  }

  let activeRequestId = 0;
  let activeTickerId = null;
  let activeWatchdogId = null;

  function clearPendingTimers() {
    if (activeTickerId !== null) {
      clearInterval(activeTickerId);
      activeTickerId = null;
    }
    if (activeWatchdogId !== null) {
      clearTimeout(activeWatchdogId);
      activeWatchdogId = null;
    }
  }

  function renderLoading(jobPreview, onCancel) {
    clearPendingTimers();
    body.replaceChildren();
    const box = el('div', 'reentry-state-box');
    const titleEl = el('p', 'reentry-state-title', 'Evaluating skill compatibility...');
    box.appendChild(titleEl);
    if (jobPreview.jobTitle) {
      box.appendChild(
        el(
          'p',
          'reentry-state-sub',
          `${jobPreview.jobTitle}${jobPreview.companyName ? ` · ${jobPreview.companyName}` : ''}`
        )
      );
    }
    const elapsedEl = el('p', 'reentry-muted', 'Comparing your CV profile against job requirements (0s)...');
    box.appendChild(elapsedEl);

    const cancelBtn = el('button', 'reentry-secondary-btn', 'Cancel');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', onCancel);
    box.appendChild(cancelBtn);

    body.appendChild(box);

    let seconds = 0;
    activeTickerId = setInterval(() => {
      seconds += 1;
      elapsedEl.textContent = `Comparing your CV profile against job requirements (${seconds}s)...`;
    }, 1000);
  }

  function renderError(message, apiBase) {
    body.replaceChildren();
    const box = el('div', 'reentry-error-box');
    box.appendChild(el('p', 'reentry-error-title', 'Analysis unavailable'));
    box.appendChild(el('p', 'reentry-error-text', message));
    const actions = el('div', 'reentry-cta-row');
    const retryBtn = el('button', 'reentry-primary-btn', 'Try Again');
    retryBtn.type = 'button';
    retryBtn.addEventListener('click', runJobAnalysis);
    actions.appendChild(retryBtn);

    const safeDash = safeExternalUrl(apiBase || '');
    if (safeDash) {
      const dashLink = el('a', 'reentry-secondary-btn', 'Open Dashboard');
      dashLink.href = safeDash;
      dashLink.target = '_blank';
      dashLink.rel = 'noopener noreferrer';
      actions.appendChild(dashLink);
    }
    box.appendChild(actions);
    body.appendChild(box);
  }

  function renderSkillList(title, items, toneClass, emptyText) {
    const section = el('section', 'reentry-section');
    section.appendChild(el('h3', 'reentry-section-title', `${title} (${items.length})`));

    if (items.length === 0) {
      section.appendChild(el('p', 'reentry-muted', emptyText));
      return section;
    }

    const list = el('ul', 'reentry-skill-list');
    for (const item of items) {
      const li = el('li', `reentry-skill-row ${toneClass}`);
      li.appendChild(el('span', 'reentry-skill-name', item.label));
      if (item.meta) {
        li.appendChild(el('span', 'reentry-skill-meta', item.meta));
      }
      list.appendChild(li);
    }
    section.appendChild(list);
    return section;
  }

  function renderAnalysis(analysis, apiBase) {
    body.replaceChildren();

    const isHigh = analysis.matchScore > 75;

    // Header summary
    const jobMeta = el('div', 'reentry-job-meta');
    jobMeta.appendChild(el('h2', 'reentry-job-title', analysis.jobTitle));
    jobMeta.appendChild(
      el('p', 'reentry-job-sub', `${analysis.companyName} · ${analysis.platform}`)
    );
    body.appendChild(jobMeta);

    // Match score summary card
    const scoreBox = el('div', `reentry-score-box ${isHigh ? 'reentry-tone-green' : 'reentry-tone-amber'}`);
    const scoreLine = el('div', 'reentry-score-headline');
    scoreLine.appendChild(el('span', 'reentry-score-label', `JOB MATCH: ${analysis.matchScore}%`));
    scoreLine.appendChild(el('span', 'reentry-score-status', analysis.statusLabel));
    scoreBox.appendChild(scoreLine);
    scoreBox.appendChild(el('p', 'reentry-action-line', `Recommended Action: ${analysis.recommendedAction}`));
    scoreBox.appendChild(el('p', 'reentry-headline-msg', analysis.headlineMessage));
    if (isHigh && analysis.relevantExperienceSummary) {
      scoreBox.appendChild(
        el('p', 'reentry-muted', `Relevant experience: ${analysis.relevantExperienceSummary}`)
      );
    }
    if (isHigh && Array.isArray(analysis.strengtheningSkills) && analysis.strengtheningSkills.length > 0) {
      scoreBox.appendChild(
        el('p', 'reentry-muted', `Strengths: ${analysis.strengtheningSkills.join(' · ')}`)
      );
    }

    const ctaRow = el('div', 'reentry-cta-row');
    if (isHigh) {
      const safeUrl = safeExternalUrl(analysis.applicationUrl || window.location.href);
      if (safeUrl) {
        const applyLink = el('a', 'reentry-apply-btn', 'APPLY NOW');
        applyLink.href = safeUrl;
        applyLink.target = '_blank';
        applyLink.rel = 'noopener noreferrer';
        ctaRow.appendChild(applyLink);
      }

      const saveBtn = el('button', 'reentry-secondary-btn', 'Save to Tracker');
      saveBtn.type = 'button';
      saveBtn.addEventListener('click', () => {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';
        chrome.runtime.sendMessage(
          { type: 'REENTRY_SAVE_TRACKER', jobId: analysis.id },
          (res) => {
            if (res && res.ok) {
              saveBtn.textContent = 'Saved to Tracker';
            } else {
              saveBtn.disabled = false;
              saveBtn.textContent = 'Save to Tracker';
            }
          }
        );
      });
      ctaRow.appendChild(saveBtn);
    } else {
      const dashLink = el('a', 'reentry-secondary-btn', 'Open Full Dashboard');
      dashLink.href = safeExternalUrl(apiBase) || 'http://localhost:3000';
      dashLink.target = '_blank';
      dashLink.rel = 'noopener noreferrer';
      ctaRow.appendChild(dashLink);
    }
    scoreBox.appendChild(ctaRow);
    body.appendChild(scoreBox);

    // 1. Direct Skill Matches
    body.appendChild(
      renderSkillList(
        'Direct Skill Matches',
        (analysis.matchedSkills || []).map((s) => ({
          label: s.skill,
          meta: `${s.requirementLevel === 'mandatory' ? 'Required' : 'Preferred'} · ${
            s.provenance === 'explicit'
              ? 'CV'
              : s.provenance === 'career_gap'
                ? 'Career-Break'
                : s.provenance === 'educational'
                  ? 'Educational'
                  : s.provenance === 'project_acquired'
                    ? 'Project Acquired'
                    : 'Transferable'
          }`,
        })),
        'reentry-skill-green',
        'No direct skill overlaps identified yet.'
      )
    );

    // 2. Related / Transferable Skills
    if (Array.isArray(analysis.relatedSkills) && analysis.relatedSkills.length > 0) {
      body.appendChild(
        renderSkillList(
          'Related / Transferable Skills',
          analysis.relatedSkills.map((s) => ({
            label: s.skill,
            meta: `Your skill: ${s.relatedUserSkill}`,
          })),
          'reentry-skill-green',
          'No related transferable skills mapped.'
        )
      );
    }

    // 3. Partially Matching Skills
    body.appendChild(
      renderSkillList(
        'Partially Matching Skills',
        (analysis.partialSkills || []).map((s) => ({
          label: s.skill,
          meta: `Related: ${s.relatedUserSkill}`,
        })),
        'reentry-skill-amber',
        'No partial matches detected.'
      )
    );

    // 4. Skills Not Demonstrated
    body.appendChild(
      renderSkillList(
        'Skills Not Demonstrated',
        (analysis.notDemonstratedSkills || []).map((s) => ({
          label: s.skill,
          meta: `${s.requirementLevel === 'mandatory' ? 'Mandatory' : 'Preferred'} · Not demonstrated`,
        })),
        'reentry-skill-red',
        'All listed job requirements are demonstrated in your profile.'
      )
    );

    // Case 2: Recommended Projects from Developer Database
    if (!isHigh && Array.isArray(analysis.recommendedProjects) && analysis.recommendedProjects.length > 0) {
      const projSection = el('section', 'reentry-section');
      projSection.appendChild(el('h3', 'reentry-section-title', 'Recommended Practical Projects'));
      projSection.appendChild(
        el(
          'p',
          'reentry-proj-guidance',
          'Complete these projects to strengthen your profile and improve your compatibility with similar job opportunities.'
        )
      );

      for (const rec of analysis.recommendedProjects) {
        const card = el('div', 'reentry-proj-card');
        card.appendChild(el('p', 'reentry-proj-title', rec.project.title));
        card.appendChild(
          el(
            'p',
            'reentry-proj-meta',
            `${rec.project.difficulty} · ${rec.project.estimatedTime} · Covers: ${[
              ...rec.matchedMissingSkills,
              ...rec.matchedPartialSkills,
            ].join(', ')}`
          )
        );
        projSection.appendChild(card);
      }

      body.appendChild(projSection);
    }

    const recheckBtn = el('button', 'reentry-text-btn', 'Re-analyze current listing');
    recheckBtn.type = 'button';
    recheckBtn.addEventListener('click', runJobAnalysis);
    body.appendChild(recheckBtn);
  }

  function runJobAnalysis() {
    setDrawerOpen(true);
    const job = extractVisibleJob();
    job.rawJobText = (job.rawJobText || '').slice(0, 12000).trim();

    if (!job.rawJobText || job.rawJobText.length < 50) {
      clearPendingTimers();
      renderError(
        'Could not detect a complete job description on this page yet. Open a specific job listing panel and click Try Again.'
      );
      return;
    }

    const requestId = ++activeRequestId;
    renderLoading(job, () => {
      activeRequestId += 1;
      clearPendingTimers();
      renderError('Analysis cancelled. Click Try Again whenever you are ready.');
    });

    activeWatchdogId = setTimeout(() => {
      if (requestId !== activeRequestId) return;
      activeRequestId += 1;
      clearPendingTimers();
      renderError(
        'The analysis took longer than expected without a response. Make sure your ReEntry AI Dashboard tab is open and signed in, then click Try Again.'
      );
    }, 32000);

    try {
      chrome.runtime.sendMessage(
        {
          type: 'REENTRY_ANALYZE_JOB',
          payload: job,
        },
        (response) => {
          if (requestId !== activeRequestId) return;
          clearPendingTimers();

          if (chrome.runtime.lastError) {
            const errMsg = chrome.runtime.lastError.message || 'Extension communication error.';
            renderError(
              errMsg.toLowerCase().includes('context invalidated')
                ? 'The ReEntry AI extension was updated or reloaded. Please refresh this page once and click ReEntry AI Match again.'
                : errMsg
            );
            return;
          }
          if (!response || !response.ok) {
            renderError(
              (response && response.error) || 'Job match analysis failed.',
              response && response.apiBase
            );
            return;
          }
          renderAnalysis(response.analysis, response.apiBase);
        }
      );
    } catch (err) {
      if (requestId !== activeRequestId) return;
      clearPendingTimers();
      const errMsg = err instanceof Error ? err.message : String(err);
      renderError(
        errMsg.toLowerCase().includes('context invalidated')
          ? 'The ReEntry AI extension was updated or reloaded. Please refresh this page once and click ReEntry AI Match again.'
          : errMsg || 'Unable to contact extension background service.'
      );
    }
  }

  launcher.addEventListener('click', () => {
    if (drawer.classList.contains('reentry-hidden')) {
      runJobAnalysis();
    } else {
      setDrawerOpen(false);
    }
  });

  closeBtn.addEventListener('click', () => setDrawerOpen(false));

  // Allow popup to trigger analysis on active tab
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message && message.type === 'REENTRY_TRIGGER_ANALYSIS') {
      runJobAnalysis();
      sendResponse({ ok: true });
    }
  });
})();

// Regression test: when Kontynuuj aplikowanie opens a new tab (non-pracuj URL),
// PracujApplier must set _externalTakeover and must NOT emit 'submitted' from
// submitApplication.
//
// We exercise this without a real browser by directly invoking fillApplication()
// with a crafted mock page that simulates the popup scenario.

import { describe, test, expect } from '@jest/globals';

// ── Minimal mock browser with targetcreated event support ─────────────────────

function makeMockBrowser(popupUrlToEmit) {
  const handlers = new Map();
  return {
    on(event, handler) {
      if (!handlers.has(event)) handlers.set(event, []);
      handlers.get(event).push(handler);
    },
    off(event, handler) {
      if (!handlers.has(event)) return;
      handlers.set(event, handlers.get(event).filter(h => h !== handler));
    },
    // Emit targetcreated to all registered handlers. Called during waitForNavigation
    // to simulate the async new-tab open that happens in a real browser.
    emitTargetCreated() {
      const list = handlers.get('targetcreated') || [];
      for (const h of list) h({ url: () => popupUrlToEmit });
    }
  };
}

function makeMockPage({ popupUrl = null } = {}) {
  const browser = makeMockBrowser(popupUrl);

  const page = {
    _browser: browser,
    browser() { return browser; },
    url() { return 'https://www.pracuj.pl/praca/job-1'; },

    evaluate(fn) {
      const src = fn.toString();
      // Kontynuuj button: found and clicked (does NOT emit popup — popup fires async)
      if (src.includes('kontynuuj') || src.includes('continue')) {
        return Promise.resolve(true);
      }
      // Aplikuj button: found
      if (src.includes('aplikuj') || src.includes('apply')) {
        return Promise.resolve(true);
      }
      // Checkbox evaluation
      if (src.includes('checkbox')) {
        return Promise.resolve(undefined);
      }
      return Promise.resolve(false);
    },

    waitForFunction() { return Promise.resolve(); },

    // waitForNavigation: emit the popup during the async wait to simulate real timing
    waitForNavigation() {
      if (popupUrl) {
        // Emit on next tick so the listener is already registered
        Promise.resolve().then(() => browser.emitTargetCreated());
      }
      return Promise.reject(new Error('timeout — no navigation on original tab'));
    },

    screenshot() { return Promise.resolve(Buffer.from('')); },
    content() { return Promise.resolve('<html></html>'); },
    $() { return Promise.resolve(null); },
  };

  return page;
}

// ── Minimal applier harness ───────────────────────────────────────────────────

import { PracujApplier } from '../appliers/pracuj.js';

function makeApplier(page) {
  const applier = new PracujApplier('pracuj.pl', {}, { newPage: async () => page });

  applier.humanDelay = async () => {};
  applier.dismissCookies = async () => {};
  applier.detectCaptcha = async () => ({ type: 'none', requiresHuman: false });
  applier.handleCloudflare = async () => {};
  applier.isExternalRedirect = (url, domain) => {
    try { return !new URL(url).hostname.endsWith(domain); } catch { return false; }
  };
  applier.captureEvidence = async () => ({ screenshot: '/tmp/fake.png', html: null, json: null });
  applier.captureStep2Evidence = async () => ({ screenshot: '/tmp/fake.png', html: null, json: null });
  applier.screenshotOnError = async () => '/tmp/fake.png';
  applier.captureError = async () => '/tmp/fake.png';

  return applier;
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('PracujApplier — Kontynuuj new-tab popup detection', () => {
  test('sets _externalTakeover.popup=true when targetcreated fires with non-pracuj URL', async () => {
    const popupUrl = 'https://app.traffit.com/career/apply/123';
    const page = makeMockPage({ popupUrl });
    const applier = makeApplier(page);

    await applier.fillApplication(page, {
      jobId: 'test-popup-job',
      jobUrl: 'https://www.pracuj.pl/praca/job-1',
      coverLetter: null
    });

    expect(applier._externalTakeover).not.toBeNull();
    expect(applier._externalTakeover.popup).toBe(true);
    expect(applier._externalTakeover.url).toBe(popupUrl);
  });

  test('_externalTakeover.url matches the popup URL exactly', async () => {
    const popupUrl = 'https://workable.com/jobs/apply/abc';
    const page = makeMockPage({ popupUrl });
    const applier = makeApplier(page);

    await applier.fillApplication(page, {
      jobId: 'test-popup-url',
      jobUrl: 'https://www.pracuj.pl/praca/job-2',
      coverLetter: null
    });

    expect(applier._externalTakeover).not.toBeNull();
    expect(applier._externalTakeover.url).toBe(popupUrl);
  });

  test('does NOT set _externalTakeover when no popup fires (internal step 2)', async () => {
    const page = makeMockPage({ popupUrl: null });
    const applier = makeApplier(page);

    await applier.fillApplication(page, {
      jobId: 'test-no-popup',
      jobUrl: 'https://www.pracuj.pl/praca/job-3',
      coverLetter: null
    });

    expect(applier._externalTakeover).toBeNull();
  });
});

describe('PracujApplier — submitConfirmationScreenshot on _applyResult', () => {
  test('dziekujemy auto-submit path sets submitConfirmationScreenshot on _applyResult', async () => {
    const page = makeMockPage({ popupUrl: null });
    page.evaluate = function(fn) {
      const src = fn.toString();
      if (src.includes('dziekujemy') || src.includes('Udało się')) {
        return Promise.resolve({ yes: true, reason: 'dziekujemy-host' });
      }
      return Promise.resolve(false);
    };

    const applier = makeApplier(page);
    applier._currentQueueItem = { jobId: 'test-dziekujemy', jobUrl: 'https://www.pracuj.pl/praca/job-5' };
    applier._externalTakeover = null;
    applier._applyResult = null;

    await applier.submitApplication(page);

    expect(applier._applyResult).not.toBeNull();
    expect(applier._applyResult.submitConfirmationScreenshot).toBe('/tmp/fake.png');
  });
});

describe('PracujApplier — popup does not produce submitted confirmation', () => {
  test('_externalTakeover is set so submitApplication enters external-filler branch, not auto-submit', async () => {
    const popupUrl = 'https://app.traffit.com/career/apply/456';
    const page = makeMockPage({ popupUrl });

    // Patch evaluate to handle the dziekujemy check in submitApplication
    const origEval = page.evaluate.bind(page);
    page.evaluate = function(fn) {
      const src = fn.toString();
      if (src.includes('dziekujemy') || src.includes('Udało się') || src.includes('autoSubmitted')) {
        return Promise.resolve({ yes: false });
      }
      return origEval(fn);
    };

    const applier = makeApplier(page);

    // Pre-seed the takeover state as fillApplication would leave it after the popup
    applier._externalTakeover = { url: popupUrl, urlBeforeContinue: 'https://www.pracuj.pl/praca/job-4', popup: true };
    applier._currentQueueItem = { jobId: 'test-no-submitted', jobUrl: 'https://www.pracuj.pl/praca/job-4' };
    applier._applyResult = null;

    // submitApplication will call fillAndMaybeSubmit which needs a real page.
    // It will fail with a missing-method error on our stub page, which is fine —
    // the important assertion is that it did NOT take the dziekujemy auto-submit
    // branch (which would set _applyResult or return silently).
    // We assert _applyResult is still null (external-filler path, not auto-confirm).
    try {
      await applier.submitApplication(page);
    } catch {
      // Expected — external-filler hits missing page methods on the stub
    }

    // The auto-submit confirmation must NOT have been set — it only gets set
    // in the dziekujemy branch or the external-filler 'submitted' result,
    // neither of which should fire here.
    expect(applier._applyResult).toBeNull();
  });
});

describe('PracujApplier — Firecrawl prefetch on external takeover', () => {
  test('submitApplication calls prefetchWithFirecrawl with the takeover URL', async () => {
    const popupUrl = 'https://app.traffit.com/career/apply/999';
    const page = makeMockPage({ popupUrl: null });

    page.evaluate = function(fn) {
      const src = fn.toString();
      if (src.includes('dziekujemy') || src.includes('Udało się')) {
        return Promise.resolve({ yes: false });
      }
      return Promise.resolve(false);
    };

    const applier = makeApplier(page);
    applier._externalTakeover = { url: popupUrl, urlBeforeContinue: 'https://www.pracuj.pl/praca/job-99', popup: true };
    applier._currentQueueItem = { jobId: 'test-prefetch', jobUrl: 'https://www.pracuj.pl/praca/job-99' };
    applier._applyResult = null;

    const prefetchedUrls = [];
    applier.prefetchWithFirecrawl = async (u) => { prefetchedUrls.push(u); return { success: false }; };

    try { await applier.submitApplication(page); } catch { /* external-filler will fail on stub */ }

    expect(prefetchedUrls).toContain(popupUrl);
  });
});

describe('PracujApplier — _externalTakeover wins over dziekujemy hostname', () => {
  test('when _externalTakeover set and page is on dziekujemy host, routes through external-filler not submitted_dziekujemy', async () => {
    const popupUrl = 'https://careers.google.com/jobs/apply/789';
    const page = makeMockPage({ popupUrl: null });

    // Simulate: pracuj navigated the original tab to dziekujemy.pracuj.pl
    page.url = () => 'https://dziekujemy.pracuj.pl/';
    // goto navigates to the external URL — track it was called
    const gotoUrls = [];
    page.goto = async (url) => { gotoUrls.push(url); return; };
    // evaluate: dziekujemy check returns yes=true IFF it runs before _externalTakeover check
    // (which would be the old buggy ordering). With correct ordering, evaluate is never
    // called for the dziekujemy check when _externalTakeover is set.
    page.evaluate = function(fn) {
      const src = fn.toString();
      if (src.includes('dziekujemy') || src.includes('Udało się')) {
        return Promise.resolve({ yes: true, reason: 'dziekujemy-host' });
      }
      return Promise.resolve(false);
    };

    const applier = makeApplier(page);
    applier._externalTakeover = { url: popupUrl, urlBeforeContinue: 'https://www.pracuj.pl/praca/job-6', popup: true };
    applier._currentQueueItem = { jobId: 'test-dziekujemy-override', jobUrl: 'https://www.pracuj.pl/praca/job-6' };
    applier._applyResult = null;

    try {
      await applier.submitApplication(page);
    } catch {
      // Expected — external-filler hits missing page methods on the stub
    }

    // Must have navigated to the popup URL (external-takeover branch ran)
    expect(gotoUrls).toContain(popupUrl);
    // Must NOT have set submitted_dziekujemy (dziekujemy branch did not short-circuit)
    expect(applier._applyResult?.confirmation).not.toBe('submitted_dziekujemy');
  });
});

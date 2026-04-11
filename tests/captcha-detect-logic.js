/**
 * Pure CAPTCHA detection logic extracted from BaseBrowserAutomation.detectCaptcha()
 * in appliers/base-browser.js (the page.evaluate() callback).
 *
 * Returns { type, requiresHuman } — mirrors the real implementation exactly.
 * Any change to the detection heuristics in base-browser.js must be mirrored here.
 *
 * @param {object} dom - Minimal DOM-like object for testing:
 *   {
 *     scripts: string[],          // Array of script src values
 *     iframes: { src, title }[],  // Array of iframe elements
 *     elements: { classes, attrs, id }[], // Queryable elements
 *     bodyText: string,           // document.body.innerText
 *   }
 * @returns {{ type: string, requiresHuman: boolean }}
 */
export function detectCaptchaWithMeta(dom) {
  const scripts = dom.scripts || [];
  const iframes = dom.iframes || [];
  const elements = dom.elements || [];
  const bodyText = (dom.bodyText || '').toLowerCase();

  function querySelector(selector) {
    return elements.find(el => matchesSelector(el, selector)) || null;
  }

  function matchesSelector(el, selector) {
    if (selector.startsWith('#')) return el.id === selector.slice(1);

    const attrContains = selector.match(/^\[([^*=\]]+)\*="?([^"\]]*)"?\]$/);
    if (attrContains) {
      const [, attr, val] = attrContains;
      return (el.attrs?.[attr] || '').includes(val);
    }
    const attrPresent = selector.match(/^\[([^\]]+)\]$/);
    if (attrPresent) {
      const [, attr] = attrPresent;
      return attr in (el.attrs || {});
    }
    const classAttr = selector.match(/^\.([^[]+)(\[.+\])$/);
    if (classAttr) {
      const [, cls, attrSel] = classAttr;
      if (!(el.classes || []).includes(cls)) return false;
      return matchesSelector(el, attrSel);
    }
    if (selector.startsWith('.')) return (el.classes || []).includes(selector.slice(1));

    // compound selectors like "[data-hcaptcha-widget-id], .h-captcha"
    if (selector.includes(',')) {
      return selector.split(',').some(s => matchesSelector(el, s.trim()));
    }
    return false;
  }

  const hasV3Script = scripts.some(src =>
    src.includes('recaptcha/api.js') && src.includes('render=')
  );

  // .g-recaptcha widget (v2 family)
  const v2Widget = querySelector('.g-recaptcha');
  if (v2Widget) {
    const size = (v2Widget.attrs?.['data-size'] || '').toLowerCase();
    if (size === 'invisible') return { type: 'recaptcha-v2-invisible', requiresHuman: false };
    return { type: 'recaptcha-v2', requiresHuman: true };
  }

  // reCAPTCHA iframe (api2 or bframe) — means a v2 challenge was triggered
  const recaptchaIframe = iframes.find(f =>
    (f.src || '').includes('recaptcha/api2') ||
    ((f.src || '').includes('recaptcha') && (f.src || '').includes('bframe'))
  );
  if (recaptchaIframe) return { type: 'recaptcha-v2', requiresHuman: true };

  if (hasV3Script) return { type: 'recaptcha-v3', requiresHuman: false };

  // hCaptcha
  const hcaptchaIframe = iframes.find(f => (f.src || '').includes('hcaptcha.com'));
  const hcaptchaWidget = querySelector('[data-hcaptcha-widget-id], .h-captcha');
  if (hcaptchaIframe || hcaptchaWidget) {
    const widgetEl = hcaptchaWidget;
    const size = (widgetEl?.attrs?.['data-size'] || '').toLowerCase();
    if (size === 'invisible') return { type: 'hcaptcha-invisible', requiresHuman: false };
    if (hcaptchaIframe) {
      const title = (hcaptchaIframe.title || '').toLowerCase();
      if (title.includes('widget') && !title.includes('checkbox')) {
        return { type: 'hcaptcha-invisible', requiresHuman: false };
      }
    }
    return { type: 'hcaptcha', requiresHuman: true };
  }

  // Generic fallback
  const hasCaptchaEl = querySelector('#captcha') ||
                       querySelector('[data-captcha]') ||
                       querySelector('[name*="captcha"]');
  const hasTextClue = bodyText.includes('security verification') ||
                      bodyText.includes("prove you're not a robot") ||
                      bodyText.includes('weryfikacja bezpieczeństwa') ||
                      bodyText.includes('complete the captcha');
  if (hasCaptchaEl || hasTextClue) return { type: 'generic', requiresHuman: true };

  return { type: 'none', requiresHuman: false };
}

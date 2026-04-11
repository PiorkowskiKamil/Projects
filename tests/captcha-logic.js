/**
 * Pure CAPTCHA detection logic, extracted from the page.evaluate() callback
 * inside BaseBrowserAutomation.detectCaptcha() in appliers/base-browser.js.
 *
 * Any change to the detection heuristics in base-browser.js must be mirrored here.
 *
 * @param {object} dom - Minimal DOM-like object for testing:
 *   {
 *     scripts: string[],          // Array of script src values
 *     iframes: { src, title }[],  // Array of iframe elements
 *     elements: { selector, attrs }[], // Queryable elements with attributes
 *     bodyText: string,           // document.body.innerText
 *   }
 * @returns {string|null}
 */
export function detectCaptchaFromDom(dom) {
  const scripts = dom.scripts || [];
  const iframes = dom.iframes || [];
  const elements = dom.elements || [];
  const bodyText = (dom.bodyText || '').toLowerCase();

  // Helper: querySelector over our elements array
  function querySelector(selector) {
    // Very lightweight selector matching for test purposes
    return elements.find(el => matchesSelector(el, selector)) || null;
  }

  function matchesSelector(el, selector) {
    // id selector: #foo
    if (selector.startsWith('#')) {
      return el.id === selector.slice(1);
    }
    // attribute selector: [attr] or [attr*=val]
    const attrContains = selector.match(/^\[([^*=\]]+)\*="?([^"\]]*)"?\]$/);
    if (attrContains) {
      const [, attr, val] = attrContains;
      return (el.attrs?.[attr] || '').includes(val);
    }
    const attrExact = selector.match(/^\[([^\]=]+)="?([^"\]]*)"?\]$/);
    if (attrExact) {
      const [, attr, val] = attrExact;
      return el.attrs?.[attr] === val;
    }
    const attrPresent = selector.match(/^\[([^\]]+)\]$/);
    if (attrPresent) {
      const [, attr] = attrPresent;
      return attr in (el.attrs || {});
    }
    // class + attribute: .g-recaptcha[data-sitekey]
    const classAttr = selector.match(/^\.([^[]+)(\[.+\])$/);
    if (classAttr) {
      const [, cls, attrSel] = classAttr;
      if (!(el.classes || []).includes(cls)) return false;
      return matchesSelector(el, attrSel);
    }
    // class selector: .foo
    if (selector.startsWith('.')) {
      return (el.classes || []).includes(selector.slice(1));
    }
    return false;
  }

  // reCAPTCHA v3 — script URL contains render= param
  const hasV3Script = scripts.some(src =>
    src.includes('recaptcha/api.js') && src.includes('render=')
  );
  if (hasV3Script) return 'recaptcha_v3';

  // reCAPTCHA v2 — iframe with recaptcha/api2 or bframe
  const recaptchaIframe = iframes.find(f =>
    (f.src || '').includes('recaptcha/api2') ||
    ((f.src || '').includes('recaptcha') && (f.src || '').includes('bframe'))
  );
  if (recaptchaIframe) return 'recaptcha_v2';

  // reCAPTCHA v2 widget root
  const v2Widget = querySelector('.g-recaptcha[data-sitekey]');
  if (v2Widget) {
    const size = v2Widget.attrs?.['data-size'] || '';
    if (size === 'invisible') return 'recaptcha_v3';
    return 'recaptcha_v2';
  }

  // hCaptcha
  const hcaptchaIframe = iframes.find(f => (f.src || '').includes('hcaptcha.com'));
  const hcaptchaWidget = querySelector('[data-hcaptcha-widget-id]') ||
                         querySelector('.h-captcha[data-sitekey]');
  if (hcaptchaIframe || hcaptchaWidget) {
    const widgetEl = hcaptchaWidget;
    const size = widgetEl?.attrs?.['data-size'] || '';
    if (size === 'invisible') return 'hcaptcha_invisible';
    if (hcaptchaIframe) {
      const title = (hcaptchaIframe.title || '').toLowerCase();
      if (title.includes('widget')) return 'hcaptcha_invisible';
    }
    return 'hcaptcha_interactive';
  }

  // Generic fallback
  const hasCaptchaEl = querySelector('#captcha') ||
                       querySelector('[data-captcha]') ||
                       querySelector('[name*="captcha"]');
  const hasTextClue = bodyText.includes('security verification') ||
                      bodyText.includes("prove you're not a robot") ||
                      bodyText.includes('weryfikacja bezpieczeństwa') ||
                      bodyText.includes('complete the captcha');
  if (hasCaptchaEl || hasTextClue) return 'generic';

  return null;
}

# Task 02 — Remove highlight on company-name hyperlink

## Request
User: "Keep the hyperlink on the company name but remove the highlight"

## Findings (pre-dispatch recon)
Company name appears as a clickable gowork link in two places:
- `js/rendering.js:159` — table row, inside `<td class="col-company">`
- `js/modal.js:27` — modal header, inside `<div class="company-name">`

Neither has custom CSS for the nested `<a>`, so they fall back to browser default link styling (blue text + underline), which on the dark theme reads as "highlighted."

`mark.search-highlight` (styles.css:438) is a different thing — that's the yellow search-match wrap from `highlight()` in `utils.js:108`. User most likely means the link styling, not the search highlight. Engineer should clarify visually if needed.

## Scope
CSS-only change. Add rules that make `<a>` inside `.col-company` and inside `.modal-header .company-name` inherit the surrounding text color and drop the underline, while leaving the element clickable.

## Out of scope
- Don't touch `rendering.js` or `modal.js` — link markup stays.
- Don't alter `.modal-description a` (that's for inline links in job descriptions, unrelated).
- Don't touch the `<mark class="search-highlight">` wrap unless the user clarifies they meant that.

## Status
Dispatching engineer.

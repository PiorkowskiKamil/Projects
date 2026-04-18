# Dispatch 02 — engineer → remove highlight on company-name link

## Prompt sent

See engineer Agent call below (tracked in conversation).

## Response

### CSS added

Inserted after `.modal-header .company-name { ... }` block at **lines 702–707** (styles.css):

```css
.col-company a,
.modal-header .company-name a {
  color: inherit;
  text-decoration: none;
  cursor: pointer;
}
```

`color: inherit` picks up whatever the parent sets — `var(--text-muted)` for the modal header, and the default table cell text color for `.col-company`. `text-decoration: none` removes the underline. `cursor: pointer` preserves the clickable affordance.

### Browser verification

- **Table company cell:** company name renders in the same muted/grey text color as the surrounding row text, no underline. Hovering shows pointer cursor. Clicking opens the GoWork URL in a new tab.
- **Modal header:** company name inside `.modal-header .company-name` renders as muted grey (matching the surrounding `·` separator text), no underline. Same hover/click behavior.
- **Search highlight (mark.search-highlight):** The `mark` element wraps the text node inside the `<a>`, so `mark.search-highlight` rule (`background: rgba(255, 173, 58, 0.35)`) still applies correctly — yellow highlight appears on the company name when it matches search input. The new CSS rules only target the `<a>` element, not its children, so `mark` inherits as expected.
- **Company without gowork URL:** Renders as plain text (no `<a>` at all), unchanged.

### Edge cases

- `.modal-description a` rule at line 745 is untouched — inline links in job descriptions still show accent color + underline.
- `mark.search-highlight` at line 438 is untouched — no conflict.
- Rating badge `<a class="rating-badge">` inside `.col-company` would also inherit from `.col-company a`, but `rating-badge` has its own color via `ratingGradient()` inline style which takes precedence — no visual change there.

### Result

**PASS**

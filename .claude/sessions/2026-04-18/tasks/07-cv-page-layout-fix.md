# Task 07 — Fix 2-page CVs with near-empty page 1

## Request
User: "2 CVs have generated a header and the rest of the description on second page leaving the 1st page virtually empty."

## Findings so far
- Page count check (pdfinfo): 5 CVs are 1-page, 2 are 2-page.
- Affected: `/tmp/Kamil_Piorkowski_ADP_DataScientist_EN.pdf` (linkedin) and `/tmp/Kamil_Piorkowski_7N_AIEngineer_EN.pdf` (indeed). Both are the largest (~74K; others are 63–69K).
- Template: `cv-template/template-engineering.html` — body has `min-height:297mm`, `.entry` has `page-break-inside:avoid`. Likely cause: an `.entry` or content block taller than a single page's residual space (after the dark header) can't fit on page 1, gets pushed whole to page 2 by `page-break-inside:avoid` — leaving page 1 visually empty.

## Scope
- Diagnose the exact overflow/break cause in ADP and 7N configs vs. the working 5.
- Fix so all 7 CVs render on a single page when content fits, OR degrade gracefully (fill page 1 first, continue on page 2) when they genuinely don't fit.
- Regenerate the 2 affected PDFs after fix. Confirm all 7 are ≤ 2 pages AND page 1 is substantially filled.
- Do NOT touch the working 5 configs unless the fix applies to them too (e.g. CSS change in shared template).

## Out of scope
- Don't rewrite bullet selection for ADP/7N unless content volume is the root cause and there's no CSS-level fix.
- Don't change the template's visual design (dark header bar, gradient background, two-column layout). Only affect page-flow / overflow behavior.

## Status
Dispatching engineer.

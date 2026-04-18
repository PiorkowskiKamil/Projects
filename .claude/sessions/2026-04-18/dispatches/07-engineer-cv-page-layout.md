# Dispatch 07 — engineer → fix 2-page CV layout (ADP + 7N)

## Prompt sent
See engineer Agent call below (tracked in conversation).

## Response

### Diagnosis

The root cause is the `.body` grid div overflowing A4 height by **5px** (1128px vs 1123px A4 at 96dpi).

The overflow has two contributing factors in ADP/7N configs versus COMARCH:
1. **Profile text is 16px taller**: ADP/7N summaries are ~80px rendered height vs COMARCH's 64px — longer sentences that wrap an extra line. This pushes the EXPERIENCE section 16px lower.
2. **One blockchain-automation bullet is longer**: ADP/7N selects bullet id=6 ("Read and applied technical documentation on proxies, nodes, bots, and on-chain mechanics independently" — wraps to 2 lines) vs COMARCH which selects a shorter bullet. This makes the `blockchain-automation` entry 14px taller (96px vs 82px).

The two factors together produce a `.body` grid 1128px tall. COMARCH's body is 1123px — exactly at the A4 boundary.

When the `.body` CSS Grid container overflows the A4 boundary, Chromium's print engine cannot split the grid across pages (CSS Grid containers are non-fragmentable by default in Chromium). It places the entire `.body` div on page 2. The dark `.header` div (155px, not inside `.body`) remains on page 1, resulting in a near-empty page 1 (header only) and all content on page 2.

Measured evidence:
- ADP body: `top=171px, height=956px → bottom=1127px` (1128px total scroll height)
- COMARCH body: `top=171px, height=927px → bottom=1098px` (1123px total scroll height)
- EXPERIENCE section in ADP: `top=604px, bottom=1059px`
- Last `.entry` (memecoin-b2b): `top=943px, bottom=1025px` — only 5px of padding caused overflow

### Option chosen: C (reduce `.body` bottom padding)

Changed `.body { padding: 0 16mm 14mm }` → `.body { padding: 0 16mm 8mm }` in both templates.

**Why C over A/B/D:**
- Option A (relax `page-break-inside: avoid` on entries) doesn't fix the root cause — the grid container itself is non-fragmentable in Chromium.
- Option B (lower bullet counts per config) changes content; the content level is correct.
- Option D (raise threshold) would affect bullet selection scoring, not the layout.
- Option C directly removes the 23px of bottom padding causing the overflow, with no content or visual-design change. 6mm bottom padding (23px) is sufficient whitespace; 14mm (53px) was excessive.

### Exact diff

**`cv-template/template-engineering.html` line 17:**
```
- .body{padding:0 16mm 14mm;}
+ .body{padding:0 16mm 8mm;}
```

**`cv-template/template-support.html` line 14:**
```
- .body{padding:0 16mm 14mm;}
+ .body{padding:0 16mm 8mm;}
```

### Final page counts (all 7 + DataFuze)

| PDF | Pages |
|-----|-------|
| Kamil_Piorkowski_7N_AIEngineer_EN.pdf | 1 |
| Kamil_Piorkowski_ADP_DataScientist_EN.pdf | 1 |
| Kamil_Piorkowski_COMARCH_QA_EN.pdf | 1 |
| Kamil_Piorkowski_DataFuze_EN.pdf | 1 |
| Kamil_Piorkowski_ERGO_DataEngineer_EN.pdf | 1 |
| Kamil_Piorkowski_PKOFinat_SystemsAnalyst_EN.pdf | 1 |
| Kamil_Piorkowski_TalkieAI_ConversationalSpec_EN.pdf | 1 |
| Kamil_Piorkowski_WIOSNA_PHPDev_EN.pdf | 1 |

### Visual spot-check for previously-affected PDFs

Page 1 of ADP and 7N now contains:
- Dark header (name, headline, contact row)
- PROFILE section with 2-line summary
- PROJECTS section (AI Job Hunter + Open Mind Property with skill tags and bullets)
- EXPERIENCE section (all 4 roles + gap entry)
- Sidebar: SKILLS, EDUCATION, LANGUAGES

Confirmed via `pdftotext -f 1 -l 1` — full content extracted from page 1 only. No page 2 exists.

Post-fix body heights: ADP=1123px, 7N=1123px, COMARCH=1123px (all exactly at A4 boundary).

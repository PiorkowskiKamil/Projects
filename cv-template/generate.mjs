#!/usr/bin/env node
/**
 * CV Generator — reads bullet pool + job config, injects into template, renders PDF.
 *
 * Usage:
 *   node cv-template/generate.mjs --config cv-template/configs/datafuze.json --lang en
 *   node cv-template/generate.mjs --config cv-template/configs/datafuze.json --lang pl
 *
 * Selection modes:
 *   "manual"  — bullet IDs listed explicitly in config.bullets / config.projectBullets
 *   "auto"    — bullets scored against JD keywords; threshold/min/max control selection
 */

import { readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runPreflight } from './preflight.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, '..');
const VAULT_ROOT = resolve(PROJECT_ROOT, '..', 'Rag Setup', 'vault', 'wiki');
const RENDER_SCRIPT = resolve(
  process.env.HOME, '.claude', 'plugins', 'marketplaces', 'claude-plugins-official',
  'plugins', 'skill-creator', 'skills', 'cv-tailor', 'scripts', 'render_pdf.js'
);

// ── CLI args ──────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const configPath = args[args.indexOf('--config') + 1];
const lang = (args[args.indexOf('--lang') + 1] || 'en').toLowerCase();

if (!configPath) {
  console.error('Usage: node generate.mjs --config configs/<job>.json --lang en|pl');
  process.exit(1);
}

// ── Load data ─────────────────────────────────────────────────────────────────
const pool = JSON.parse(readFileSync(resolve(VAULT_ROOT, 'kamil-bullet-pool.json'), 'utf8'));
const config = JSON.parse(readFileSync(resolve(PROJECT_ROOT, configPath), 'utf8'));
const templateFile = config.roleType === 'support'
  ? resolve(__dirname, 'template-support.html')
  : resolve(__dirname, 'template-engineering.html');
let html = readFileSync(templateFile, 'utf8');

const L = lang;
const t = (obj) => (typeof obj === 'string' ? obj : (obj[L] || obj.en || ''));

// ── Bullet scoring (auto-selection mode) ──────────────────────────────────────
// Tag weights per role domain — how much each tag contributes to relevance
const DOMAIN_TAG_WEIGHTS = {
  engineering: {
    engineering: 40, ai: 35, fullstack: 35, 'claude-sdk': 35, backend: 30, automation: 30, 'prompt-engineering': 30,
    frontend: 25, docker: 25, aws: 25, 'react-native': 25, puppeteer: 25, debugging: 25, kibana: 25,
    infrastructure: 20, qa: 20, testing: 20, performance: 20, logs: 20, rpc: 20, security: 20,
    troubleshooting: 15, documentation: 15, confluence: 15, research: 15, 'self-directed': 15, solana: 15, technical: 15, jira: 15, proxies: 15,
    'active-directory': 10, identity: 10, mfa: 10, vpn: 10, microsoft: 10, compliance: 10, 'data-protection': 10,
    sla: 10, kpi: 10, operations: 10, team: 10, training: 10, notion: 10, 'anti-bot': 10, consulting: 10,
    discipline: 10, adaptability: 10, nft: 10, discord: 10, management: 8,
    l1: 5, licensing: 5, banking: 5, support: 5, b2b: 5, 'client-facing': 5, english: 5, communication: 5,
    helix: 5, sales: 5, commission: 5, investment: 5, 'token-sale': 5, trading: 5
  },
  support: {
    support: 40, 'client-facing': 35, english: 30, troubleshooting: 30, 'active-directory': 30,
    microsoft: 25, helix: 25, jira: 25, technical: 25, debugging: 25, kibana: 25, mfa: 25, vpn: 25, identity: 25,
    documentation: 20, confluence: 20, logs: 20, licensing: 20, security: 20, sla: 20, compliance: 20, 'data-protection': 20, banking: 20, l1: 20, communication: 20, operations: 15, b2b: 15,
    training: 15, team: 15, adaptability: 15, notion: 10, consulting: 10, sales: 10, 'anti-bot': 10,
    management: 10, automation: 10, qa: 10, testing: 10, performance: 10, discipline: 10, 'self-directed': 10, kpi: 10,
    engineering: 5, ai: 8, backend: 5, frontend: 5, fullstack: 5, 'claude-sdk': 10, 'prompt-engineering': 10,
    docker: 5, aws: 5, infrastructure: 5, 'react-native': 5, puppeteer: 5, research: 5, nft: 5, solana: 5, rpc: 5, discord: 5,
    commission: 5, investment: 5, 'token-sale': 5, proxies: 5, trading: 5
  },
  operations: {
    management: 40, operations: 35, b2b: 30, sales: 30, 'client-facing': 25, automation: 25, team: 25, commission: 25,
    ai: 20, consulting: 20, licensing: 20, communication: 20, adaptability: 20, kpi: 20, 'token-sale': 15, investment: 15,
    support: 15, english: 15, training: 15, compliance: 15, documentation: 15, research: 15, 'anti-bot': 15, jira: 15,
    engineering: 10, solana: 10, nft: 10, discord: 10, qa: 10, 'self-directed': 10, notion: 10,
    backend: 5, frontend: 5, fullstack: 5, 'claude-sdk': 5, 'prompt-engineering': 5, docker: 5, aws: 5, infrastructure: 5,
    'react-native': 5, puppeteer: 5, technical: 5, troubleshooting: 5, debugging: 5, logs: 5, kibana: 5, confluence: 10,
    'active-directory': 5, identity: 5, mfa: 5, vpn: 5, microsoft: 5, security: 10, sla: 10, 'data-protection': 10,
    banking: 10, l1: 5, helix: 5, proxies: 5, rpc: 5, performance: 5, testing: 5, trading: 5, discipline: 10
  },
  qa: {
    qa: 40, testing: 35, automation: 30, performance: 30, debugging: 30,
    ai: 25, 'claude-sdk': 20, 'prompt-engineering': 20, jira: 20, engineering: 20, logs: 20, kibana: 20, technical: 20, troubleshooting: 20,
    documentation: 15, kpi: 15, research: 15, 'self-directed': 15, confluence: 10, security: 10, 'data-protection': 10,
    support: 10, operations: 10, management: 10, team: 10, notion: 10, discipline: 10, adaptability: 10,
    'client-facing': 5, english: 5, b2b: 5, commission: 5, sales: 5, consulting: 5, investment: 5, 'token-sale': 5, 'anti-bot': 5,
    backend: 10, frontend: 5, fullstack: 10, docker: 10, aws: 10, infrastructure: 10, 'react-native': 5, puppeteer: 15,
    'active-directory': 5, identity: 5, mfa: 5, vpn: 5, microsoft: 5, helix: 5, l1: 5, licensing: 5, banking: 5, compliance: 10, sla: 10,
    proxies: 5, rpc: 5, solana: 5, nft: 5, discord: 5, trading: 5, communication: 5, training: 5, 'anti-bot': 5
  },
};

function scoreBullet(bullet, jdKeywords, roleType) {
  const text = bullet.en.toLowerCase();
  const bulletTags = bullet.tags || [];
  const tagWeights = DOMAIN_TAG_WEIGHTS[roleType] || DOMAIN_TAG_WEIGHTS.engineering;

  // Tag relevance: 0–60 pts
  const rawTagScore = bulletTags.reduce((sum, tag) => sum + (tagWeights[tag] || 0), 0);
  const sortedWeights = Object.values(tagWeights).sort((a, b) => b - a);
  const bestPossible = sortedWeights.slice(0, bulletTags.length).reduce((a, b) => a + b, 0) || 1;
  const tagScore = Math.round((rawTagScore / bestPossible) * 60);

  // Keyword match: 0–40 pts
  const matched = jdKeywords.filter(kw => text.includes(kw.toLowerCase()));
  const keywordScore = jdKeywords.length > 0
    ? Math.round((matched.length / jdKeywords.length) * 40)
    : 0;

  // Distinctiveness: +40 pts for bullets manually flagged as rare / hard-won / high-leverage
  const distinctiveBonus = bullet.distinctive ? 40 : 0;

  return Math.min(140, tagScore + keywordScore + distinctiveBonus);
}

function autoSelect(bullets, jdKeywords, roleType, min, max, threshold) {
  // Score every bullet
  const scored = bullets.map(b => ({
    ...b,
    score: scoreBullet(b, jdKeywords, roleType)
  })).sort((a, b) => b.score - a.score);

  // Start with bullets above threshold
  let selected = scored.filter(b => b.score >= threshold);

  // Enforce minimum — if too few pass threshold, take top-N regardless
  if (selected.length < min) {
    selected = scored.slice(0, min);
  }

  // Enforce maximum — trim lowest scorers if over cap
  if (selected.length > max) {
    selected = selected.slice(0, max);
  }

  return selected;
}

// ── Resolve bullet selection (manual or auto) ─────────────────────────────────
const selectionMode = config.selectionMode || 'manual';
const jdKeywords    = config.jdKeywords || [];
const threshold     = config.threshold ?? 50;
const minRole       = config.minBulletsPerRole    ?? 3;
const maxRole       = config.maxBulletsPerRole    ?? 5;
const minProject    = config.minBulletsPerProject ?? 3;
const maxProject    = config.maxBulletsPerProject ?? 5;

// ── Always include required roles ─────────────────────────────────────────────
// Roles marked required:true in the pool appear on every CV regardless of config.
// They are appended after the config's explicit role list if not already present.
const requiredRoleIds = pool.roles
  .filter(r => r.required)
  .map(r => r.id);

const configRoles = config.roles || Object.keys(config.bullets || {}).filter(id => !config.projects?.includes(id));
const mergedRoles = [
  ...configRoles,
  ...requiredRoleIds.filter(id => !configRoles.includes(id))
];

if (requiredRoleIds.some(id => !configRoles.includes(id))) {
  console.log(`Required roles auto-added: ${requiredRoleIds.filter(id => !configRoles.includes(id)).join(', ')}`);
}

if (selectionMode === 'auto') {
  console.log(`Auto-selection: threshold=${threshold}, min=${minRole}, max=${maxRole}, keywords=[${jdKeywords.join(', ')}]`);
}

function getSelectedBullets(allBullets, entityId, isProject) {
  if (selectionMode === 'auto') {
    const min = isProject ? minProject : minRole;
    const max = isProject ? maxProject : maxRole;
    const selected = autoSelect(allBullets, jdKeywords, config.roleType, min, max, threshold);
    if (selectionMode === 'auto') {
      console.log(`  ${entityId}: scored ${allBullets.length} bullets → selected ${selected.length} (scores: ${selected.map(b => b.score).join(', ')})`);
    }
    return selected.map(b => b.id);
  }
  // Manual mode
  if (isProject) return config.projectBullets?.[entityId] || allBullets.map(b => b.id);
  return config.bullets?.[entityId] || allBullets.map(b => b.id);
}

// ── Build zone: contact ───────────────────────────────────────────────────────
const contact = pool.contact;
const contactHtml = `${contact.email} &nbsp;·&nbsp; ${contact.phone} &nbsp;·&nbsp; ${t(contact.location)} &nbsp;·&nbsp; ${pool.contact.languages[L].map(l => l.lang + ' ' + l.level).join(' · ')}`;

// ── Build zone: profile ───────────────────────────────────────────────────────
const summaryLines = config.summary[L] || config.summary.en;
const profileHtml = summaryLines.join('<br>');

// ── Build zone: projects ──────────────────────────────────────────────────────
const projectsHtml = config.projects.map(pid => {
  const proj = pool.projects.find(p => p.id === pid);
  if (!proj) { console.warn(`⚠ Project not found: ${pid}`); return ''; }
  const selectedIds = getSelectedBullets(proj.bullets, pid, true);
  const bullets = proj.bullets.filter(b => selectedIds.includes(b.id));
  const tags = proj.stack.map(s => `<span class="applied-tag">${s}</span>`).join('');
  const lis = bullets.map(b => `<li>${t(b)}</li>`).join('');
  return `<div class="entry">
    <div class="entry-header"><span class="entry-title">${t(proj.name)}</span></div>
    <div class="skills-applied-label">${lang === 'pl' ? 'Użyte technologie' : 'Skills applied'}</div>
    <div class="skills-applied">${tags}</div>
    <ul>${lis}</ul>
  </div>`;
}).join('');

// ── Build zone: experience ────────────────────────────────────────────────────
const roleIds = mergedRoles;

const experienceHtml = roleIds.map(roleId => {
  const role = pool.roles.find(r => r.id === roleId);
  if (!role) { console.warn(`⚠ Role not found: ${roleId}`); return ''; }
  const selectedIds = getSelectedBullets(role.bullets, roleId, false);
  const bullets = role.bullets.filter(b => selectedIds.includes(b.id));
  const lis = bullets.map(b => `<li>${t(b)}</li>`).join('');
  return `<div class="entry">
    <div class="entry-header">
      <span class="entry-title">${t(role.title)}</span>
      <span class="entry-date">${t(role.period)}</span>
    </div>
    <div class="entry-company">${t(role.company)}</div>
    <ul>${lis}</ul>
  </div>`;
}).join('') + (config.gap ? `<div class="gap-entry"><p>${t(config.gap)}</p></div>` : '');

// ── Build zone: skills ────────────────────────────────────────────────────────
const skillsData = config.skills[L] || config.skills.en;
const skillsHtml = Object.entries(skillsData).map(([group, items]) => {
  const tags = items.map(i => `<span class="skill-tag">${i}</span>`).join('');
  return `<div class="skill-group"><div class="skill-group-label">${group}</div><div class="skill-list">${tags}</div></div>`;
}).join('');

// ── Minimum bullet check ──────────────────────────────────────────────────────
mergedRoles.forEach(roleId => {
  const role = pool.roles.find(r => r.id === roleId);
  if (!role) return;
  const selectedIds = getSelectedBullets(role.bullets, roleId, false);
  if (selectedIds.length < minRole) {
    console.warn(`⚠ Bullet minimum violated: role "${roleId}" has ${selectedIds.length} bullet(s) — minimum is ${minRole}`);
  }
});
config.projects.forEach(pid => {
  const proj = pool.projects.find(p => p.id === pid);
  if (!proj) return;
  const selectedIds = getSelectedBullets(proj.bullets, pid, true);
  if (selectedIds.length < minProject) {
    console.warn(`⚠ Bullet minimum violated: project "${pid}" has ${selectedIds.length} bullet(s) — minimum is ${minProject}`);
  }
});

// ── ATS mitigation check ──────────────────────────────────────────────────────
const mainColumnText = (profileHtml + projectsHtml + experienceHtml).toLowerCase();
const sidebarSkills = Object.values(skillsData).flat();
const uncovered = sidebarSkills.filter(skill =>
  !mainColumnText.includes(skill.toLowerCase().replace(/ \(.*?\)/g, ''))
);
if (uncovered.length > 0) {
  console.warn(`⚠ ATS warning: sidebar skills with no main-column mention: ${uncovered.join(', ')}`);
}

// ── Build zone: education + languages ────────────────────────────────────────
const eduHtml = pool.education.map(e => `<div class="edu-entry">
  <div class="edu-degree">${t(e.degree)}</div>
  <div class="edu-school">${t(e.institution)}</div>
  <div class="edu-date">${t(e.period)}</div>
</div>`).join('');

const langsHtml = pool.contact.languages[L].map(l =>
  `<div class="lang-row"><span>${l.lang}</span><span class="lang-level">${l.level}</span></div>`
).join('');

// ── Inject all zones ──────────────────────────────────────────────────────────
const labels = pool.sectionLabels;
// No icons — section titles have strong enough typographic hierarchy via
// uppercase + letter-spacing + border-bottom (impeccable: every element earns its place)
const sectionIcons = {
  profile:    '',
  projects:   '',
  experience: '',
  skills:     '',
  education:  '',
  languages:  '',
};
const replacements = {
  '<!-- ZONE:name -->':              contact.name,
  '<!-- ZONE:headline -->':          t(config.headline),
  '<!-- ZONE:contact -->':           contactHtml,
  '<!-- ZONE:profile -->':           profileHtml,
  '<!-- ZONE:projects -->':          projectsHtml,
  '<!-- ZONE:experience -->':        experienceHtml,
  '<!-- ZONE:skills -->':            skillsHtml,
  '<!-- ZONE:education -->':         eduHtml,
  '<!-- ZONE:languages -->':         langsHtml,
  '<!-- ZONE:label:profile -->':     t(labels.profile),
  '<!-- ZONE:label:projects -->':    t(labels.projects),
  '<!-- ZONE:label:experience -->':  t(labels.experience),
  '<!-- ZONE:label:skills -->':      t(labels.skills),
  '<!-- ZONE:label:education -->':   t(labels.education),
  '<!-- ZONE:label:languages -->':   t(labels.languages),
};
for (const [marker, content] of Object.entries(replacements)) {
  html = html.replace(marker, content ?? '');
}

// ── Write HTML and render PDF ─────────────────────────────────────────────────
const jobSlug = config.job.replace(/\s+/g, '_');
const htmlOut = `/tmp/cv_${jobSlug}_${L}.html`;
const pdfOut  = `/tmp/Kamil_Piorkowski_${jobSlug}_${L.toUpperCase()}.pdf`;

writeFileSync(htmlOut, html);
console.log(`\nHTML written: ${htmlOut}`);
execFileSync('node', [RENDER_SCRIPT, htmlOut, pdfOut]);
console.log(`PDF written:  ${pdfOut}`);

const absoluteConfigPath = resolve(PROJECT_ROOT, configPath);
const absolutePdfPath = pdfOut;
const preflight = await runPreflight({ configPath: absoluteConfigPath, pdfPath: absolutePdfPath });
if (preflight.status === 'fail') {
  console.error('\n✗ PREFLIGHT FAILED — PDF was generated but failed quality checks:\n');
  for (const issue of preflight.issues.filter(i => i.level === 'hard')) {
    console.error(`  ✗ [${issue.rule}] ${issue.detail}`);
  }
  process.exit(1);
} else if (preflight.status === 'warn') {
  console.warn('\n⚠ PREFLIGHT WARNINGS:');
  for (const w of preflight.issues.filter(i => i.level === 'warn')) {
    console.warn(`  ⚠ [${w.rule}] ${w.detail}`);
  }
}

if (preflight.status !== 'fail') {
  if (process.env.CV_NO_OPEN === '1') {
    console.log('CV_NO_OPEN=1 set — skipping Preview.');
  } else {
    execFileSync('open', ['-a', 'Preview', pdfOut]);
    console.log('Opened in Preview.');
  }
} else {
  console.error('PDF not opened — fix the issues above and regenerate.');
}

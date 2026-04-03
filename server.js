// AI Job Hunter — Express server with auto-refresh scraping
import 'dotenv/config';
import express from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execFile } from 'child_process';
import { promisify } from 'util';
import * as cheerio from 'cheerio';
import puppeteerExtra from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { runScrape } from './scrape.js';

const execFileAsync = promisify(execFile);

const anthropic = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = 3000;
const SCRAPE_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
const KEYWORDS_PATH = join(__dirname, 'data', 'search-keywords.json');
const WEBHOOK_PATH = join(__dirname, 'data', 'webhook-config.json');

function loadWebhookConfig() {
  try { return JSON.parse(readFileSync(WEBHOOK_PATH, 'utf-8')); }
  catch { return {}; }
}
function saveWebhookConfig(config) {
  try { writeFileSync(WEBHOOK_PATH, JSON.stringify(config, null, 2)); } catch {}
}

function loadSearchKeywords() {
  try { return JSON.parse(readFileSync(KEYWORDS_PATH, 'utf-8')); }
  catch { return []; }
}
function saveSearchKeywords(keywords) {
  try { writeFileSync(KEYWORDS_PATH, JSON.stringify(keywords, null, 2)); } catch {}
}

const app = express();

app.use(express.json({ limit: '2mb' }));

// ── Rate limiter for AI generation ────────────────────────────
const aiRateLimit = { count: 0, resetAt: 0 };
function checkAIRateLimit() {
  const now = Date.now();
  if (now > aiRateLimit.resetAt) {
    aiRateLimit.count = 0;
    aiRateLimit.resetAt = now + 60000;
  }
  if (aiRateLimit.count >= 10) return false;
  aiRateLimit.count++;
  return true;
}

// ── Serve static files (dashboard) ─────────────────────────────
app.use(express.static(__dirname, {
  index: 'index.html',
  extensions: ['html']
}));

// ── API: Get all jobs ──────────────────────────────────────────
app.get('/api/jobs', (req, res) => {
  const dataPath = join(__dirname, 'data', 'jobs.json');
  if (!existsSync(dataPath)) {
    return res.json({ jobs: [], runs: [] });
  }
  try {
    const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'Failed to read job data' });
  }
});

// ── API: Trigger manual scrape ─────────────────────────────────
let scrapeInProgress = false;

app.post('/api/scrape', async (req, res) => {
  if (scrapeInProgress) {
    return res.json({ status: 'already_running', message: 'Scrape already in progress' });
  }

  scrapeInProgress = true;
  const customQuery = req.body?.query?.slice(0, 100)?.trim() || null;
  const searchKeywords = Array.isArray(req.body?.searchKeywords)
    ? req.body.searchKeywords.slice(0, 50).map(k => String(k).slice(0, 100).trim()).filter(Boolean)
    : [];
  // Persist user keywords for auto-scrapes
  if (searchKeywords.length) saveSearchKeywords(searchKeywords);

  console.log(`\n[server] Manual scrape triggered${customQuery ? ` with query: "${customQuery}"` : ''}${searchKeywords.length ? ` with ${searchKeywords.length} user keywords` : ''}`);

  try {
    const result = await runScrape(null, { customQuery, searchKeywords });
    res.json({ status: 'completed', ...result });
  } catch (err) {
    res.status(500).json({ status: 'failed', error: err.message });
  } finally {
    scrapeInProgress = false;
  }
});

// ── API: Search keywords ──────────────────────────────────────
app.get('/api/search-keywords', (req, res) => {
  res.json(loadSearchKeywords());
});

app.put('/api/search-keywords', (req, res) => {
  const keywords = Array.isArray(req.body)
    ? req.body.slice(0, 50).map(k => String(k).slice(0, 100).trim()).filter(Boolean)
    : [];
  saveSearchKeywords(keywords);
  res.json({ saved: keywords.length });
});

// ── API: Webhook config ───────────────────────────────────────
app.get('/api/webhook-config', (req, res) => res.json(loadWebhookConfig()));
app.put('/api/webhook-config', (req, res) => {
  const config = { discordWebhook: (req.body?.discordWebhook || '').slice(0, 300) };
  saveWebhookConfig(config);
  res.json({ saved: true });
});

// Discord alert proxy — sends job matches to Discord webhook
app.post('/api/discord-alert', async (req, res) => {
  const { jobs: alertJobs } = req.body;
  const config = loadWebhookConfig();
  if (!config.discordWebhook) return res.status(400).json({ error: 'No Discord webhook configured' });
  if (!alertJobs?.length) return res.json({ sent: 0 });

  try {
    const embeds = alertJobs.slice(0, 10).map(j => ({
      title: j.title,
      description: `**${j.company}** — ${j.matchScore}% match`,
      url: j.url,
      color: j.matchScore >= 90 ? 0x2ecc71 : j.matchScore >= 80 ? 0x3498db : 0x95a5a6,
      fields: [
        ...(j.salaryMin ? [{ name: 'Salary', value: `${(j.salaryMin/1000).toFixed(0)}k-${(j.salaryMax/1000).toFixed(0)}k PLN`, inline: true }] : []),
        { name: 'Type', value: j.type, inline: true },
        { name: 'Source', value: j.source, inline: true }
      ],
      timestamp: new Date().toISOString()
    }));

    await fetch(config.discordWebhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'AI Job Hunter', embeds })
    });

    res.json({ sent: embeds.length });
  } catch (err) {
    res.status(500).json({ error: 'Discord webhook failed: ' + err.message });
  }
});

// ── API: Scrape status ─────────────────────────────────────────
app.get('/api/status', (req, res) => {
  const dataPath = join(__dirname, 'data', 'jobs.json');
  let jobCount = 0;
  let lastRun = null;

  if (existsSync(dataPath)) {
    try {
      const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
      jobCount = (data.jobs || []).length;
    } catch { /* ignore */ }
  }

  let lastRunNewJobs = 0;
  const runsPath = join(__dirname, 'data', 'runs.json');
  if (existsSync(runsPath)) {
    try {
      const runs = JSON.parse(readFileSync(runsPath, 'utf-8'));
      lastRun = runs[0]?.timestamp || null;
      // Sum new jobs from the most recent batch of runs (same timestamp)
      if (runs.length) {
        const batchTime = runs[0]?.timestamp;
        lastRunNewJobs = runs.filter(r => r.timestamp === batchTime).reduce((s, r) => s + (r.new || 0), 0);
      }
    } catch { /* ignore */ }
  }

  res.json({
    scrapeInProgress,
    jobCount,
    lastRun,
    lastRunNewJobs,
    nextRun: lastRun
      ? new Date(new Date(lastRun).getTime() + SCRAPE_INTERVAL_MS).toISOString()
      : 'pending',
    intervalMinutes: SCRAPE_INTERVAL_MS / 60000
  });
});

// ── API: Get company ratings ─────────────────────────────────
app.get('/api/ratings', (req, res) => {
  const ratingsPath = join(__dirname, 'data', 'company-ratings.json');
  if (!existsSync(ratingsPath)) {
    return res.json({});
  }
  try {
    const data = JSON.parse(readFileSync(ratingsPath, 'utf-8'));
    res.json(data);
  } catch {
    res.json({});
  }
});

// ── API: Fetch full job description on demand ─────────────────
app.get('/api/job-description', async (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'Missing url param' });
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';

  try {
    // JustJoin.it: SSR page has rich HTML description
    if (url.includes('justjoin.it/offers/')) {
      const slug = url.split('/offers/')[1];
      // JustJoin redirects /offers/ to /job-offer/
      const pageRes = await fetch(`https://justjoin.it/job-offer/${slug}`, {
        headers: { 'User-Agent': UA },
        redirect: 'follow'
      });
      if (pageRes.ok) {
        const html = await pageRes.text();
        const $ = cheerio.load(html);
        // Find the smallest MuiBox-root div containing rich text (description section)
        const candidates = $('div.MuiBox-root').filter((i, el) => {
          const h = $(el).html() || '';
          return h.includes('<p') && (h.includes('<strong>') || h.includes('<ul>')) && h.length > 200 && h.length < 30000;
        }).toArray().sort((a, b) => ($(a).html() || '').length - ($(b).html() || '').length);
        if (candidates.length) {
          return res.json({ description: $(candidates[0]).html(), source: 'ssr' });
        }
      }
    }

    // Pracuj.pl: extract structured sections from __NEXT_DATA__
    // Uses curl because Cloudflare blocks Node.js fetch via TLS fingerprinting
    if (url.includes('pracuj.pl/praca/')) {
      try {
        const { stdout: html } = await execFileAsync('curl', [
          '-s', '-L', '-H', `User-Agent: ${UA}`, url
        ], { timeout: 15000, maxBuffer: 2 * 1024 * 1024 });
        const $ = cheerio.load(html);
        const nextData = $('#__NEXT_DATA__');
        if (nextData.length) {
          try {
            const nd = JSON.parse(nextData.html());
            const offer = nd.props?.pageProps?.dehydratedState?.queries?.[0]?.state?.data;
            if (offer?.sections) {
              let desc = '';
              for (const section of offer.sections) {
                if (section.title) desc += `<h3>${section.title}</h3>`;
                const model = section.model || {};
                if (model.paragraphs) {
                  desc += model.paragraphs.filter(p => p.trim()).map(p => `<p>${p}</p>`).join('');
                }
                if (model.bullets) {
                  desc += '<ul>' + model.bullets.map(b => `<li>${b}</li>`).join('') + '</ul>';
                }
                const allItems = [...(model.items || []), ...(model.customItems || [])];
                if (allItems.length) {
                  desc += '<ul>' + allItems.map(it => `<li>${typeof it === 'string' ? it : it.name || ''}</li>`).join('') + '</ul>';
                }
                // subSections (e.g. requirements-expected, requirements-optional)
                for (const sub of (section.subSections || [])) {
                  if (sub.title) desc += `<h4>${sub.title}</h4>`;
                  const sm = sub.model || {};
                  if (sm.bullets) desc += '<ul>' + sm.bullets.map(b => `<li>${b}</li>`).join('') + '</ul>';
                  const subItems = [...(sm.items || []), ...(sm.customItems || [])];
                  if (subItems.length) desc += '<ul>' + subItems.map(it => `<li>${typeof it === 'string' ? it : it.name || ''}</li>`).join('') + '</ul>';
                }
              }
              if (desc.length > 100) {
                return res.json({ description: desc, source: 'next-data' });
              }
            }
          } catch { /* ignore parse errors */ }
        }
      } catch (err) {
        console.error('[api] Pracuj.pl curl fetch failed:', err.message);
      }
    }

    // Generic fallback: fetch the page and try multiple extraction strategies
    const htmlRes = await fetch(url, {
      headers: { 'User-Agent': UA },
      redirect: 'follow'
    });
    if (!htmlRes.ok) {
      return res.json({ description: '', source: 'none' });
    }
    const html = await htmlRes.text();
    const $ = cheerio.load(html);

    // Strategy 1: JSON-LD JobPosting schema
    let ldDescription = '';
    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const ld = JSON.parse($(el).html());
        const items = ld['@graph'] || (Array.isArray(ld) ? ld : [ld]);
        for (const item of items) {
          if (item['@type'] === 'JobPosting' && item.description) {
            ldDescription = item.description;
            return false; // break .each()
          }
        }
      } catch { /* ignore */ }
    });
    if (ldDescription) return res.json({ description: ldDescription, source: 'ld+json' });

    // Strategy 2: Common job description selectors
    const selectors = [
      '[data-testid="job-description"]',
      '.job-description', '.offer-description', '.description-content',
      '[class*="description"]', 'article'
    ];
    for (const sel of selectors) {
      const el = $(sel).first();
      if (el.length && el.html().length > 100) {
        return res.json({ description: el.html(), source: 'selector' });
      }
    }

    return res.json({ description: '', source: 'none' });
  } catch (err) {
    console.error('[api] Job description fetch error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── Shared context builders ──────────────────────────────────
function buildJobContext(job) {
  return [
    `Title: ${job.title}`,
    `Company: ${job.company}`,
    job.location ? `Location: ${job.location}` : '',
    job.type ? `Work type: ${job.type}` : '',
    job.experience ? `Experience level: ${job.experience}` : '',
    job.skills?.length ? `Required skills: ${job.skills.join(', ')}` : '',
    job.salaryMin && job.salaryMax ? `Salary: ${job.salaryMin}-${job.salaryMax} PLN/month` : '',
    job.description && job.description !== job.title ? `Description: ${job.description}` : ''
  ].filter(Boolean).join('\n');
}

function buildProfileContext(profile) {
  return [
    `Name: ${profile.name}`,
    `Current/target role: ${profile.title}`,
    profile.skills?.length ? `Skills: ${profile.skills.join(', ')}` : '',
    profile.experience ? `Experience level: ${profile.experience}` : '',
    profile.preferredType ? `Preferred work type: ${profile.preferredType}` : '',
    profile.summary ? `Professional summary: ${profile.summary}` : '',
    profile.workHistory?.length ? `Work history:\n${profile.workHistory.map(w => `- ${w.title} at ${w.company} (${w.from}–${w.to})\n  ${w.description}`).join('\n')}` : '',
    profile.education?.length ? `Education:\n${profile.education.map(e => `- ${e.degree} at ${e.institution} (${e.from}–${e.to})`).join('\n')}` : '',
    profile.projects?.length ? `Key projects:\n${profile.projects.map(p => `- ${p.name} [${p.techStack}]: ${p.description}${p.link ? ' (' + p.link + ')' : ''}`).join('\n')}` : '',
    profile.certifications?.length ? `Certifications:\n${profile.certifications.map(c => `- ${c.name} — ${c.issuer} (${c.date})`).join('\n')}` : '',
    profile.languages?.length ? `Languages: ${profile.languages.map(l => `${l.language} (${l.level})`).join(', ')}` : ''
  ].filter(Boolean).join('\n');
}

// ── Experience transformation prompt ─────────────────────────
const EXPERIENCE_TRANSFORMATION_PROMPT = `IMPORTANT — Experience transformation rules:
When the candidate has limited formal work experience but an extensive project portfolio:
- Present projects as the PRIMARY experience section, not a secondary appendix
- Frame each project with impact language: "Designed and developed...", "Architected...", "Implemented..."
- Map IT support skills to AI-relevant transferable skills:
  * Troubleshooting → systematic debugging and problem decomposition
  * User communication → stakeholder communication and requirements gathering
  * System administration → infrastructure and deployment awareness
  * Ticket management → workflow optimisation and process improvement
- Emphasise the VOLUME of work (e.g. 31 projects in <6 months = exceptional learning velocity)
- Lead with technical skills and projects, not employment history
- Position self-taught learning as a strength: "Self-directed learner who built X production-quality projects..."
- For bilingual candidates: highlight this prominently — it's a key differentiator in Warsaw
- Don't apologise for career changes — frame IT support → AI as an evolution
- Connect helpdesk skills to AI work: understanding user needs, systematic problem-solving, technical communication
- Show passion through the sheer volume and variety of independent work`;

// ── AI: Generate Cover Letter ─────────────────────────────────
app.post('/api/generate-cover-letter', async (req, res) => {
  if (!anthropic) {
    return res.status(503).json({ error: 'AI features require an API key. Set ANTHROPIC_API_KEY in .env' });
  }
  if (!checkAIRateLimit()) {
    return res.status(429).json({ error: 'Rate limit exceeded. Max 10 generations per minute.' });
  }

  const { profile, job, language = 'en' } = req.body;
  if (!profile || !job) {
    return res.status(400).json({ error: 'Missing profile or job data' });
  }

  const jobContext = buildJobContext(job);
  const profileContext = buildProfileContext(profile);
  const isPL = language === 'pl';

  try {
    const message = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1500,
      system: isPL
        ? `Jesteś doradcą kariery piszącym listy motywacyjne dla specjalistów IT na warszawskim rynku pracy.
Pisz WYŁĄCZNIE po polsku.

Zasady:
- 3-4 akapity maksymalnie
- Zacznij od "Szanowni Państwo z [Firma]"
- Akapit 1: Wyraź zainteresowanie stanowiskiem, wspomnij 1-2 kluczowe kwalifikacje
- Akapit 2: Połącz doświadczenie i projekty kandydata z wymaganiami oferty
- Akapit 3: Pokaż entuzjazm wobec firmy i roli
- Akapit 4: Krótkie zakończenie z wezwaniem do działania
- NIE używaj ogólnikowych fraz typu "Zwracam się z uprzejmą prośbą"
- Odwołuj się do konkretnych umiejętności z oferty pasujących do kandydata
- Odwołuj się do konkretnych projektów lub osiągnięć z profilu kandydata
- Profesjonalny ale przystępny ton
- Podpisz imieniem i nazwiskiem kandydata
- Tylko czysty tekst, bez formatowania markdown

${EXPERIENCE_TRANSFORMATION_PROMPT}`
        : `You are a career advisor writing cover letters for tech professionals in the Warsaw job market.

Rules:
- Write 3-4 paragraphs maximum
- Address "Dear Hiring Team at [Company]"
- Paragraph 1: Express genuine interest in the specific role, mention 1-2 key qualifications
- Paragraph 2: Connect the candidate's experience and projects to the job's specific requirements
- Paragraph 3: Show enthusiasm for the company and role
- Paragraph 4: Brief closing with call to action
- Do NOT use generic filler phrases like "I am writing to express my interest"
- Reference specific skills from the job listing that match the candidate
- Reference specific projects or achievements from the candidate's profile
- Professional but personable tone
- Sign off with the candidate's name
- Output plain text only, no markdown formatting

${EXPERIENCE_TRANSFORMATION_PROMPT}`,
      messages: [{
        role: 'user',
        content: `${isPL ? 'Napisz list motywacyjny dla tego kandydata aplikującego na to stanowisko.' : 'Write a cover letter for this candidate applying to this job.'}

<candidate>
${profileContext}
</candidate>

<job>
${jobContext}
</job>`
      }]
    });

    res.json({ coverLetter: message.content[0].text });
  } catch (err) {
    console.error('[AI] Cover letter generation failed:', err.message);
    res.status(500).json({ error: 'AI generation failed: ' + err.message });
  }
});

// ── AI: Generate CV ───────────────────────────────────────────
app.post('/api/generate-cv', async (req, res) => {
  if (!anthropic) {
    return res.status(503).json({ error: 'AI features require an API key. Set ANTHROPIC_API_KEY in .env' });
  }
  if (!checkAIRateLimit()) {
    return res.status(429).json({ error: 'Rate limit exceeded. Max 10 generations per minute.' });
  }

  const { profile, job, format = 'chronological', language = 'en' } = req.body;
  if (!profile || !job) {
    return res.status(400).json({ error: 'Missing profile or job data' });
  }

  const formatInstructions = {
    chronological: 'Use reverse-chronological format: Professional Summary, then Work Experience (most recent first), Projects, Skills, Education, Languages.',
    functional: 'Use functional/skills-based format: Professional Summary, then Skills & Expertise (grouped by category with examples), Key Projects, Work Experience (brief), Education, Languages.',
    hybrid: 'Use hybrid format: Professional Summary, Key Skills (brief list), Work Experience with skill highlights, Projects, Education, Languages.'
  };

  const jobContext = buildJobContext(job);
  const profileContext = buildProfileContext(profile);
  const isPL = language === 'pl';

  try {
    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 3000,
      system: isPL
        ? `Jesteś profesjonalnym autorem CV specjalizującym się w branży IT i AI na warszawskim rynku pracy.
Pisz WYŁĄCZNIE po polsku.

Twoje zadanie: Stwórz dopasowane CV dla kandydata, zoptymalizowane pod konkretną ofertę pracy.

Format: ${formatInstructions[format] || formatInstructions.chronological}

Zasady:
- Tylko czysty tekst — bez markdowna, HTML, pogrubień/kursywy
- Używaj WIELKICH LITER dla nagłówków sekcji (np. PODSUMOWANIE ZAWODOWE, DOŚWIADCZENIE)
- Używaj myślników (-) dla punktów
- Ogranicz do 1-2 stron tekstu
- Podkreślaj umiejętności i doświadczenie pasujące do wymagań oferty — pasujące umiejętności jako pierwsze
- Napisz przekonujące podsumowanie zawodowe (2-3 zdania) kierowane do docelowej roli
- Dla projektów podkreślaj osiągnięcia techniczne i użyte technologie
- Bądź konkretny i określaj ilościowo osiągnięcia gdzie to możliwe
- Nie wymyślaj doświadczenia — używaj tylko tego co podał kandydat

${EXPERIENCE_TRANSFORMATION_PROMPT}`
        : `You are a professional CV writer specialising in tech and AI industry CVs for the Warsaw job market.

Your task: Create a tailored CV for the candidate, optimised for the specific job they are targeting.

Format: ${formatInstructions[format] || formatInstructions.chronological}

Rules:
- Output plain text only — no markdown, no HTML, no bold/italic markers
- Use CAPS for section headers (e.g., PROFESSIONAL SUMMARY, WORK EXPERIENCE)
- Use dashes (-) for bullet points
- Keep to 1-2 pages of text
- Emphasise skills and experience that match the target job's requirements — list matching skills first
- Write a compelling professional summary (2-3 sentences) that speaks directly to the target role
- For projects, highlight technical achievements and technologies used
- Be specific and quantify achievements where possible
- Do not fabricate experience — only use what the candidate provides

${EXPERIENCE_TRANSFORMATION_PROMPT}`,
      messages: [{
        role: 'user',
        content: `${isPL ? 'Stwórz dopasowane CV dla tego kandydata pod tę konkretną ofertę pracy.' : 'Create a tailored CV for this candidate targeting this specific job.'}

<candidate>
${profileContext}
</candidate>

<target_job>
${jobContext}
</target_job>`
      }]
    });

    res.json({ cv: message.content[0].text, format });
  } catch (err) {
    console.error('[AI] CV generation failed:', err.message);
    res.status(500).json({ error: 'AI generation failed: ' + err.message });
  }
});

// ── AI: Interview Prep Sheet ──────────────────────────────────
app.post('/api/generate-interview-prep', async (req, res) => {
  if (!anthropic) return res.status(503).json({ error: 'AI features require an API key. Set ANTHROPIC_API_KEY in .env' });
  if (!checkAIRateLimit()) return res.status(429).json({ error: 'Rate limit exceeded. Max 10 generations per minute.' });

  const { profile: prof, job } = req.body;
  if (!prof || !job) return res.status(400).json({ error: 'Missing profile or job data' });

  try {
    const jobContext = buildJobContext(job);
    const profileContext = buildProfileContext(prof);

    const message = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 2000,
      system: `You are a career coach preparing a candidate for a job interview. Generate a practical interview prep sheet.

Include these sections:
1. COMPANY SNAPSHOT — What to know about the company (2-3 bullet points based on available info)
2. TECHNICAL QUESTIONS — 5-7 likely technical questions based on the required skills
3. BEHAVIORAL QUESTIONS — 3-4 questions common for this role level
4. YOUR TALKING POINTS — 3-4 ways to connect the candidate's experience to this role's requirements
5. QUESTIONS TO ASK THEM — 3-4 thoughtful questions the candidate should ask the interviewer

Rules:
- Be specific to this exact role and company, not generic
- Reference the candidate's actual projects and skills from their profile
- Keep each bullet concise (1-2 sentences)
- Output plain text with section headers, no markdown formatting`,
      messages: [{
        role: 'user',
        content: `Prepare me for an interview:\n\n<my_profile>\n${profileContext}\n</my_profile>\n\n<target_job>\n${jobContext}\n</target_job>`
      }]
    });

    res.json({ prep: message.content[0].text });
  } catch (err) {
    console.error('[AI] Interview prep failed:', err.message);
    res.status(500).json({ error: 'AI generation failed: ' + err.message });
  }
});

// ── AI: Extract Profile from LinkedIn / CV ───────────────────

let stealthRegistered = false;
function getPuppeteer() {
  if (!stealthRegistered) {
    puppeteerExtra.use(StealthPlugin());
    stealthRegistered = true;
  }
  return puppeteerExtra;
}

const PROFILE_EXTRACTION_PROMPT = `You are a profile data extractor. Given raw text from a LinkedIn profile or CV/resume, extract structured profile information.

Return a JSON object with these fields (include only fields you can find evidence for):

{
  "name": "Full name",
  "title": "Current or most recent job title / target role",
  "skills": ["array", "of", "technical", "skills"],
  "experience": "intern | junior | mid | senior",
  "summary": "2-3 sentence professional summary based on the profile content",
  "workHistory": [
    { "title": "Job Title", "company": "Company Name", "from": "Start year", "to": "End year or Present", "description": "Brief role description" }
  ],
  "education": [
    { "institution": "University/School", "degree": "Degree and field", "from": "Start year", "to": "End year" }
  ],
  "projects": [
    { "name": "Project Name", "techStack": "Technologies used", "description": "What it does", "link": "" }
  ],
  "certifications": [
    { "name": "Certification Name", "issuer": "Issuing Organization", "date": "Year or date" }
  ],
  "languages": [
    { "language": "Language Name", "level": "native | fluent | intermediate | basic" }
  ]
}

Rules:
- Return ONLY valid JSON, no markdown, no explanation
- For skills, extract individual technology names (e.g. "Python", "React", not "programming languages")
- For experience level, infer from total years of professional experience: 0-1=intern, 1-2=junior, 2-5=mid, 5+=senior
- For language levels, map CEFR levels: C2/C1=fluent, B2/B1=intermediate, A2/A1=basic, native=native
- Omit empty arrays (don't include "projects": [] if no projects found)
- Dates should be simple years or "Present" where applicable
- Keep descriptions concise (1-2 sentences max)`;

async function scrapeLinkedInProfile(url) {
  const pup = getPuppeteer();
  let browser;
  try {
    browser = await pup.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage']
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1024, height: 768 });
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');

    await page.setRequestInterception(true);
    page.on('request', req => {
      const type = req.resourceType();
      if (['image', 'font', 'media', 'stylesheet'].includes(type)) req.abort();
      else req.continue();
    });

    await page.goto(url, { waitUntil: 'networkidle2', timeout: 25000 });

    // Check for auth wall
    const currentUrl = page.url();
    if (currentUrl.includes('/authwall') || currentUrl.includes('/login')) {
      throw new Error('This LinkedIn profile requires sign-in to view. Only public profiles can be imported.');
    }

    // Dismiss cookie consent
    await page.evaluate(() => {
      for (const btn of document.querySelectorAll('button')) {
        const text = btn.textContent?.trim().toLowerCase();
        if (text.includes('reject') || text.includes('decline') || text === 'accept') {
          btn.click(); return;
        }
      }
    });
    await new Promise(r => setTimeout(r, 1000));

    // Scroll to load lazy sections
    await page.evaluate(async () => {
      for (let i = 0; i < 5; i++) {
        window.scrollBy(0, 800);
        await new Promise(r => setTimeout(r, 500));
      }
    });

    const text = await page.evaluate(() => document.body.innerText);
    if (!text || text.length < 100) {
      throw new Error('Could not extract profile content. The profile may be private or LinkedIn is blocking access.');
    }
    return text.slice(0, 20000);
  } finally {
    if (browser) try { await browser.close(); } catch {}
  }
}

app.post('/api/extract-profile', async (req, res) => {
  if (!anthropic) {
    return res.status(503).json({ error: 'AI features require an API key. Set ANTHROPIC_API_KEY in .env' });
  }
  if (!checkAIRateLimit()) {
    return res.status(429).json({ error: 'Rate limit exceeded. Max 10 generations per minute.' });
  }

  const { source, text, url, pdfBase64 } = req.body;
  if (!source || !['linkedin', 'cv', 'cv-pdf'].includes(source)) {
    return res.status(400).json({ error: 'Invalid source. Use "linkedin", "cv", or "cv-pdf".' });
  }

  let rawText = '';

  try {
    if (source === 'linkedin') {
      if (!url || !/^https:\/\/(www\.)?linkedin\.com\/in\/.+/.test(url)) {
        return res.status(400).json({ error: 'Invalid LinkedIn profile URL (expected https://www.linkedin.com/in/...)' });
      }
      console.log(`[AI] Scraping LinkedIn profile: ${url}`);
      rawText = await scrapeLinkedInProfile(url);
    } else if (source === 'cv') {
      if (!text || text.length < 50) {
        return res.status(400).json({ error: 'CV text too short (min 50 characters)' });
      }
      rawText = text.slice(0, 20000);
    } else if (source === 'cv-pdf') {
      if (!pdfBase64) {
        return res.status(400).json({ error: 'Missing PDF data' });
      }
      const pdfBuffer = Buffer.from(pdfBase64, 'base64');
      const pdfDoc = await getDocument({ data: new Uint8Array(pdfBuffer) }).promise;
      const pages = [];
      for (let i = 1; i <= pdfDoc.numPages; i++) {
        const page = await pdfDoc.getPage(i);
        const content = await page.getTextContent();
        pages.push(content.items.map(item => item.str).join(' '));
      }
      rawText = pages.join('\n');
      if (!rawText || rawText.length < 50) {
        return res.status(400).json({ error: 'Could not extract enough text from the PDF. It may be a scanned image.' });
      }
      rawText = rawText.slice(0, 20000);
    }

    console.log(`[AI] Extracting profile from ${source} (${rawText.length} chars)...`);
    const message = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 2000,
      system: PROFILE_EXTRACTION_PROMPT,
      messages: [{ role: 'user', content: `Extract profile data from this text:\n\n<text>\n${rawText}\n</text>` }]
    });

    const responseText = message.content[0].text;
    let profile;
    try {
      const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, responseText];
      profile = JSON.parse(jsonMatch[1].trim());
    } catch {
      return res.status(500).json({ error: 'Failed to parse AI response as JSON' });
    }

    if (!profile.name && !profile.title && !profile.skills?.length) {
      return res.status(422).json({ error: 'Could not extract meaningful profile data from the provided content' });
    }

    console.log(`[AI] Profile extracted: ${profile.name || 'unnamed'}, ${(profile.skills || []).length} skills, ${(profile.workHistory || []).length} positions`);
    res.json({ profile });
  } catch (err) {
    console.error(`[AI] Profile extraction failed (${source}):`, err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── Auto-refresh scheduler ─────────────────────────────────────
async function scheduledScrape() {
  if (scrapeInProgress) {
    console.log('[scheduler] Skipping — scrape already in progress');
    return;
  }

  scrapeInProgress = true;
  console.log(`\n[scheduler] Auto-scrape started at ${new Date().toLocaleTimeString()}`);

  try {
    const searchKeywords = loadSearchKeywords();
    await runScrape(null, searchKeywords.length ? { searchKeywords } : {});
    console.log('[scheduler] Auto-scrape completed');
  } catch (err) {
    console.error('[scheduler] Auto-scrape failed:', err.message);
  } finally {
    scrapeInProgress = false;
  }
}

// ── Start server ───────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`
  ====================================
   AI Job Hunter — Server Running
  ====================================
   Dashboard:  http://localhost:${PORT}
   API:        http://localhost:${PORT}/api/jobs
   Scrape now: POST http://localhost:${PORT}/api/scrape
   Status:     http://localhost:${PORT}/api/status

   Auto-scrape: every ${SCRAPE_INTERVAL_MS / 60000} minutes
  ====================================
  `);

  // Run first scrape on startup (if no data exists)
  const dataPath = join(__dirname, 'data', 'jobs.json');
  if (!existsSync(dataPath)) {
    console.log('[server] No job data found — running initial scrape...');
    scheduledScrape();
  } else {
    console.log('[server] Existing job data found. Next auto-scrape in 30 min.');
  }

  // Schedule recurring scrapes
  setInterval(scheduledScrape, SCRAPE_INTERVAL_MS);
});

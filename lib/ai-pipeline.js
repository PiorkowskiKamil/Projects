// AI pipeline — CV generation, cover letter generation, interview prep helpers
import { writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { launchForPdf, PDF_OPTIONS } from './browser.js';
import { log } from './logger.js';
import {
  CV_RATER_PROMPT,
  buildCVSystemPrompt, buildCLSystemPrompt,
  parseCVOutput, parseCLOutput, parseRating,
  cvTextToHtml, coverLetterToHtml
} from './cv-templates.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CVS_DIR = join(__dirname, '..', 'data', 'cvs');
const CLS_DIR = join(__dirname, '..', 'data', 'cover-letters');

export function buildJobContext(job) {
  const jobSkills = Array.isArray(job.skills) ? job.skills : [];
  return [
    `Title: ${job.title}`,
    `Company: ${job.company}`,
    job.location ? `Location: ${job.location}` : '',
    job.type ? `Work type: ${job.type}` : '',
    job.experience ? `Experience level: ${job.experience}` : '',
    jobSkills.length ? `Required skills: ${jobSkills.join(', ')}` : '',
    job.salaryMin && job.salaryMax ? `Salary: ${job.salaryMin}-${job.salaryMax} PLN/month` : '',
    job.description && job.description !== job.title ? `Description: ${job.description}` : ''
  ].filter(Boolean).join('\n');
}

export function buildProfileContext(profile) {
  const skills = Array.isArray(profile.skills) ? profile.skills : [];
  const workHistory = Array.isArray(profile.workHistory) ? profile.workHistory : [];
  const education = Array.isArray(profile.education) ? profile.education : [];
  const projects = Array.isArray(profile.projects) ? profile.projects : [];
  const certifications = Array.isArray(profile.certifications) ? profile.certifications : [];
  const languages = Array.isArray(profile.languages) ? profile.languages : [];

  return [
    `Name: ${profile.name}`,
    `Current/target role: ${profile.title}`,
    skills.length ? `Skills: ${skills.map(s => typeof s === 'string' ? s : `${s.name} (${s.level})`).join(', ')}` : '',
    profile.experience ? `Experience level: ${profile.experience}` : '',
    profile.preferredType ? `Preferred work type: ${profile.preferredType}` : '',
    profile.summary ? `Professional summary: ${profile.summary}` : '',
    workHistory.length ? `Work history:\n${workHistory.map(w => `- ${w.title} at ${w.company} (${w.from}–${w.to})\n  ${w.description}`).join('\n')}` : '',
    education.length ? `Education:\n${education.map(e => `- ${e.degree} at ${e.institution} (${e.from}–${e.to})`).join('\n')}` : '',
    projects.length ? `Key projects:\n${projects.map(p => `- ${p.name} [${p.techStack}]: ${p.description}${p.link ? ' (' + p.link + ')' : ''}`).join('\n')}` : '',
    certifications.length ? `Certifications:\n${certifications.map(c => `- ${c.name} — ${c.issuer} (${c.date})`).join('\n')}` : '',
    languages.length ? `Languages: ${languages.map(l => `${l.language} (${l.level})`).join(', ')}` : ''
  ].filter(Boolean).join('\n');
}

export async function rateCVText(anthropic, models, cvText, jobContext, profileContext) {
  const message = await anthropic.messages.create({
    model: models.smart,
    max_tokens: 1500,
    system: CV_RATER_PROMPT,
    messages: [{
      role: 'user',
      content: `<cv>\n${cvText}\n</cv>\n\n<job>\n${jobContext}\n</job>\n\n<candidate>\n${profileContext}\n</candidate>`
    }]
  });
  return parseRating(message.content[0].text);
}

export async function generatePDF(cvText, profile, template, jobId) {
  let browser;
  try {
    const launched = await launchForPdf();
    browser = launched.browser;
    const page = launched.page;
    const htmlContent = cvTextToHtml(cvText, profile, template);
    await page.setContent(htmlContent, { waitUntil: 'networkidle0' });
    const pdfBuffer = await page.pdf(PDF_OPTIONS);

    const filename = `${(jobId || 'cv-' + Date.now())}.pdf`;
    const pdfPath = join(CVS_DIR, filename);
    writeFileSync(pdfPath, pdfBuffer);

    log.info(`[AI] CV PDF generated: ${filename}`);
    return { pdfPath: `data/cvs/${filename}`, pdfBase64: pdfBuffer.toString('base64') };
  } finally {
    if (browser) try { await browser.close(); } catch {}
  }
}

export async function generateCLPdf(clText, profile, job, jobId) {
  let browser;
  try {
    const launched = await launchForPdf();
    browser = launched.browser;
    const page = launched.page;
    const htmlContent = coverLetterToHtml(clText, profile, job);
    await page.setContent(htmlContent, { waitUntil: 'networkidle0' });
    const pdfBuffer = await page.pdf(PDF_OPTIONS);

    const filename = `cl-${(jobId || Date.now())}.pdf`;
    const pdfPath = join(CLS_DIR, filename);
    writeFileSync(pdfPath, pdfBuffer);

    log.info(`[AI] Cover letter PDF generated: ${filename}`);
    return { pdfPath: `data/cover-letters/${filename}`, pdfBase64: pdfBuffer.toString('base64') };
  } finally {
    if (browser) try { await browser.close(); } catch {}
  }
}

export async function generateCoverLetter(anthropic, models, profile, job, language = 'en') {
  const jobContext = buildJobContext(job);
  const profileContext = buildProfileContext(profile);
  const isPL = language === 'pl';

  const message = await anthropic.messages.create({
    model: models.fast,
    max_tokens: 2000,
    system: buildCLSystemPrompt(language),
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

  const { coverLetter, tailoringNotes, filenameSuggestion } = parseCLOutput(message.content[0].text);

  let clPdfPath = null;
  let clPdfBase64 = null;
  try {
    const result = await generateCLPdf(coverLetter, profile, job, job.id);
    clPdfPath = result.pdfPath;
    clPdfBase64 = result.pdfBase64;
  } catch (pdfErr) {
    log.error('[AI] Cover letter PDF generation failed:', pdfErr.message);
  }

  return { coverLetter, tailoringNotes, filenameSuggestion, clPdfPath, clPdfBase64 };
}

export async function generateCV(anthropic, models, profile, job, language = 'en') {
  const jobContext = buildJobContext(job);
  const profileContext = buildProfileContext(profile);

  const message = await anthropic.messages.create({
    model: models.smart,
    max_tokens: 4000,
    system: buildCVSystemPrompt(language),
    messages: [{
      role: 'user',
      content: `<candidate>\n${profileContext}\n</candidate>\n\n<job>\n${jobContext}\n</job>`
    }]
  });

  const raw = message.content[0].text;
  const { cvText, tailoringNotes, filenameSuggestion } = parseCVOutput(raw);
  return { cv: cvText, tailoringNotes, filenameSuggestion };
}

export async function generateInterviewPrep(anthropic, models, profile, job) {
  const jobContext = buildJobContext(job);
  const profileContext = buildProfileContext(profile);

  const message = await anthropic.messages.create({
    model: models.fast,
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

  return { prep: message.content[0].text };
}

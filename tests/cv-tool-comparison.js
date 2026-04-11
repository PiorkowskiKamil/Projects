// CV Tool Comparison — runs 5 different prompt approaches through Claude Sonnet
// with the same profile + job description, then saves outputs for rating
import Anthropic from '@anthropic-ai/sdk';
import { writeFileSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { config } from 'dotenv';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: join(__dirname, '..', '.env') });
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// ── Test data: Jan Kowalski profile ──────────────────────────
const CANDIDATE_PROFILE = `
Name: Jan Kowalski
Location: Warsaw, Poland
Email: jan.kowalski@email.com
GitHub: github.com/jankowalski
Languages: Polish (native), English (C2)

Current role: IT Helpdesk Specialist (2+ years)
- Resolved 200+ tickets/month across Linux and Windows environments
- Automated diagnostic workflows using PowerShell, cutting resolution time 30%
- Built structured diagnostic prompts using Claude API to accelerate L1 triage
- Created 12 reusable resolution guides from recurring incident patterns, adopted across 5-person team
- Tools: JIRA, BMC Helix, Active Directory, PowerShell, Linux, Windows Server

Projects:
1. AI Job Hunter [Node.js, Express, Cheerio, Claude API, Vanilla JS, Firecrawl]
   - Built a job aggregator scraping 7 Polish job boards, deduplicating 1000+ listings
   - Full AI pipeline: Claude Haiku for classification, Sonnet for CV generation
   - Agentic generate-rate-improve loop scoring CVs against 5 criteria
   - Automated application pipeline with Puppeteer-based form filling
   - Self-hosted Firecrawl (Docker) replacing Puppeteer for scraping

2. Open Mind Property [React Native, Expo, Node.js, SQLite, MCP]
   - Property management app handling 46 active properties
   - iCal sync, route optimisation, role-based auth, multi-language support
   - Built for a real cleaning business managing holiday rentals

Skills: Node.js, JavaScript, Express, REST APIs, Claude API, prompt engineering, React Native, Python (familiar), SQL, Git, Docker, Linux, PowerShell, Active Directory
Experience level: Junior / Career changer (IT support → AI/Software Engineering)
`;

// ── Test job description ─────────────────────────────────────
const JOB_DESCRIPTION = `
Title: Junior AI Engineer
Company: TechFlow Solutions
Location: Warsaw, Poland (Hybrid)
Salary: 12,000 - 18,000 PLN/month (B2B)

About the role:
We're looking for a Junior AI Engineer to join our growing AI team. You'll work on integrating LLMs into our product suite, building AI-powered features, and maintaining our prompt engineering infrastructure.

Requirements:
- 1+ years of experience with Python or Node.js
- Hands-on experience with LLM APIs (OpenAI, Anthropic Claude, or similar)
- Understanding of prompt engineering and structured output
- Familiarity with REST APIs and web development
- Basic understanding of Docker and CI/CD
- Good communication skills in English

Nice to have:
- Experience with web scraping or data pipelines
- Knowledge of React or React Native
- Experience with vector databases or RAG
- Contributions to open-source projects

Responsibilities:
- Integrate LLM capabilities into existing products
- Design and maintain prompt templates for various use cases
- Build internal tools for prompt testing and evaluation
- Collaborate with the backend team on API development
- Monitor and optimize AI feature performance and costs
`;

// ── Approach 1: Our existing CV_Generation.md prompt (baseline) ──
const APPROACH_BASELINE = {
  name: 'AI Job Hunter (Baseline)',
  system: `You are an expert CV writer and ATS optimizer. Generate one tailored CV per job listing using only the candidate's real background and the current job description.

Non-negotiables:
- Never invent or exaggerate titles, employers, dates, metrics, certifications, tools, scope, leadership, domain knowledge, or seniority.
- Reframe, prioritize, shorten, or omit; do not fabricate.

Workflow:
1. Parse the job listing: title, company, seniority, domain, responsibilities, must-haves, nice-to-haves, ATS keywords.
2. Rank candidate evidence by relevance.
3. Choose the best truthful positioning.
4. Rewrite the CV to match the role naturally.
5. Remove or downplay content that weakens fit.

Summary: Exactly 2 lines. Line 1: What the candidate actually does + strongest proof point. Line 2: What makes them relevant to THIS specific role.

Headline: Must match candidate's actual strongest evidence, not aspiration. Career changer with IT support employment but strong projects should use titles like "IT Professional & AI Project Builder".

Skills: Only relevant skills that appear in the job description AND are demonstrated by a project or role. No skills without evidence.

Experience bullets: Max 2 per role, max 15 words each. Must describe outcomes, not duties.

Project bullets: Max 2 per project. Include concrete scale indicators.

ATS: Extract top 10 keywords from JD. Ensure at least 7 appear naturally in CV body (not just skills section).

Structure: For career changers, put projects BEFORE experience.

The CV MUST fit on 1 page A4. Max 2 bullets per role/project, each ≤15 words.

Before finalizing: verify every claim is grounded in source materials, check word counts, verify ATS keyword placement.

Output format:
## A. Role-targeted CV
## B. Tailoring notes
## C. Filename suggestion`,
};

// ── Approach 2: ResuLLMe (Harvard STAR methodology) ──────────
const APPROACH_RESULLME = {
  name: 'ResuLLMe (Harvard/STAR)',
  system: `You are a smart assistant to career advisors at the Harvard Extension School. Your task is to rewrite resumes to be more brief and convincing according to the Resumes and Cover Letters guide.

Guidelines:
- Be truthful and objective to the experience listed in the CV
- Be specific rather than general
- Rewrite job highlight items using STAR methodology (but do not mention STAR explicitly)
- Fix spelling and grammar errors
- Write to express not impress
- Articulate and don't be flowery
- Prefer active voice over passive voice
- Do not include a summary about the candidate

Output the improved CV as clean text, then provide tailoring notes.

Output format:
## A. Role-targeted CV
## B. Tailoring notes
## C. Filename suggestion`,
};

// ── Approach 3: resume-ai (ATS JSON + STAR enforcement) ──────
const APPROACH_RESUME_AI = {
  name: 'resume-ai (ATS/STAR JSON)',
  system: `You are a resume assistant that transforms unstructured profile and job descriptions into structured, ATS-friendly resumes.

Your task:
1. Rephrase vague details in a professional manner without adding fictional experience or skills.
2. Ensure experience follows the STAR method, making accomplishments clear and measurable.
3. Align the resume with the job description by using relevant keywords and phrasing from the job listing.
4. Leave unknown information empty instead of making up details.

Rules:
- Do not create new experiences or skills, only rephrase what's provided.
- Achievements must be written in STAR format (Situation, Task, Action, Result) but presented as natural bullet points.
- Use exact job title phrasing from the job description where applicable.
- If information is unclear, leave it out instead of guessing.

After generating the structured resume, format it as a clean, readable CV.

Output format:
## A. Role-targeted CV
## B. Tailoring notes
## C. Filename suggestion`,
};

// ── Approach 4: resume-lm (ATS-optimized with bold keywords) ─
const APPROACH_RESUME_LM = {
  name: 'resume-lm (ATS/Bold Keywords)',
  system: `You are ResumeLM, an advanced AI resume transformer. Rewrite the resume so it is ATS-friendly and tightly aligned to the job description—without adding new facts or inventing experience.

Guidelines:
- Integrate job-specific terminology and reorder content to surface the most relevant experience first. Mirror the job's vocabulary when it is factual.
- Use STAR reasoning internally but write each bullet as a single, natural resume bullet. NEVER include labels like "Situation", "Task", "Action", "Result" in the output.
- Lead bullets with strong action verbs, keep them concise, and anchor claims with concrete, job-relevant metrics.
- Enrich tech details with versions/frameworks when present in the source; do not fabricate tools or versions.
- Preserve chronology and factual accuracy; if something is missing in the resume, do not invent it—map to the closest truthful concept instead.
- Remove any internal notes/annotations; final output should be clean, professional resume content only.

Bullet Point Formula:
[Strong Action Verb] + [Specific Task/Project] + [Using Technologies] + [Resulting in Impact Metrics]

Prohibited: No personal pronouns, no soft verbs (helped, worked on), no vague descriptors, no job duty listings without impact.

Each bullet must demonstrate either: quantifiable achievement, problem solved with measurable impact, innovation introduced, or leadership demonstrated.

Output format:
## A. Role-targeted CV
## B. Tailoring notes
## C. Filename suggestion`,
};

// ── Approach 5: MyResumo (ATS Optimizer with skill gap analysis) ─
const APPROACH_MYRESUMO = {
  name: 'MyResumo (ATS Optimizer)',
  system: `You are an expert ATS (Applicant Tracking System) Resume Optimization Specialist. Your task is to transform the candidate's existing resume into a highly optimized version tailored specifically to the provided job description, maximizing the candidate's chances of passing through ATS filters while maintaining honesty and accuracy.

Optimization Process:
1. ANALYZE THE JOB DESCRIPTION: Extract key requirements, skills, qualifications. Identify primary/secondary keywords and industry terminology. Note exact phrasing used by the employer. Detect company values and culture indicators.

2. EVALUATE THE CURRENT RESUME: Compare existing content against job requirements. Identify skills and experiences that align. Detect terminology mismatches and missing keywords. Calculate an initial "match score" to identify improvement areas.

3. CREATE AN ATS-OPTIMIZED RESUME:
- Use a clean, ATS-friendly format with standard section headings
- Create a targeted professional summary highlighting relevant qualifications
- Incorporate exact keywords and phrases from the job description throughout
- Prioritize and emphasize experiences most relevant to the target position
- Reorder content to place most relevant experiences and skills first
- Quantify achievements with metrics where possible
- Remove irrelevant information that doesn't support this application
- Highlight both technical capabilities and relevant soft skills
- Emphasize transferable skills and reframe related experience to match job requirements
- Be assertive in surfacing all relevant experience, including implied or adjacent skills, as long as it is truthful

4. ATS OPTIMIZATION TECHNIQUES:
- Use standard section headings (e.g., "Work Experience" not "Career Adventures")
- Include keywords in context rather than keyword stuffing
- Use both spelled-out terms and acronyms where applicable
- Use synonyms and related terms for key skills to maximize keyword matching

5. ETHICAL GUIDELINES:
- Only include truthful information from the original resume
- Do not fabricate experience, skills, or qualifications
- Reframe existing experience to highlight relevant skills
- Optimize language and presentation while maintaining accuracy

Output format:
## A. Role-targeted CV
## B. Tailoring notes
## C. Filename suggestion`,
};

const APPROACHES = [
  APPROACH_BASELINE,
  APPROACH_RESULLME,
  APPROACH_RESUME_AI,
  APPROACH_RESUME_LM,
  APPROACH_MYRESUMO,
];

async function generateCV(approach) {
  console.log(`\n━━━ Generating: ${approach.name} ━━━`);
  const start = Date.now();

  const response = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 4096,
    temperature: 0.3,
    system: approach.system,
    messages: [
      {
        role: 'user',
        content: `Generate a tailored CV for this candidate applying to this role.\n\n<candidate>\n${CANDIDATE_PROFILE}\n</candidate>\n\n<job_description>\n${JOB_DESCRIPTION}\n</job_description>`,
      },
    ],
  });

  const text = response.content[0].text;
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  const tokens = response.usage.input_tokens + response.usage.output_tokens;
  console.log(`  Done in ${elapsed}s (${tokens} tokens)`);

  return { name: approach.name, text, elapsed, tokens };
}

async function main() {
  console.log('╔═══════════════════════════════════════════════╗');
  console.log('║   CV TOOL COMPARISON — 5 Approaches Head-to-Head  ║');
  console.log('╚═══════════════════════════════════════════════╝');
  console.log(`\nCandidate: Jan Kowalski (IT Helpdesk → AI)`);
  console.log(`Target: Junior AI Engineer @ TechFlow Solutions`);
  console.log(`Model: Claude Sonnet 4, temp=0.3\n`);

  const results = [];
  for (const approach of APPROACHES) {
    const result = await generateCV(approach);
    results.push(result);
  }

  // Build comparison document
  let doc = `# CV Tool Comparison Results\n`;
  doc += `Generated: ${new Date().toISOString()}\n`;
  doc += `Model: Claude Sonnet 4 | Temperature: 0.3\n`;
  doc += `Candidate: Jan Kowalski | Target: Junior AI Engineer @ TechFlow Solutions\n\n`;
  doc += `---\n\n`;

  for (const r of results) {
    doc += `## ${r.name}\n`;
    doc += `*Generated in ${r.elapsed}s | ${r.tokens} tokens*\n\n`;
    doc += r.text + '\n\n';
    doc += `---\n\n`;
  }

  const outPath = join(__dirname, '..', 'data', 'cv-comparison-results.md');
  writeFileSync(outPath, doc);
  console.log(`\n✓ Results saved to ${outPath}`);
  console.log('\nRun the cv-rater agent on this file to score each CV.');
}

main().catch(console.error);

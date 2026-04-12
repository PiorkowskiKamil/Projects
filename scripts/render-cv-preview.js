#!/usr/bin/env node
// Renders a CV or Cover Letter to PDF + PNG for visual review.
// Usage: node scripts/render-cv-preview.js [--index N] [--sample] [--cl]
// Output: data/cv-preview/cv-preview.{html,pdf,png} or cl-preview.{html,pdf,png}

import { readFileSync, mkdirSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { cvTextToHtml, coverLetterToHtml } from '../lib/cv-templates.js';
import { launchForPdf, PDF_OPTIONS } from '../lib/browser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const PREVIEW_DIR = join(ROOT, 'data', 'cv-preview');

// Parse flags
const indexArg = process.argv.findIndex(a => a === '--index');
const queueIndex = indexArg >= 0 ? parseInt(process.argv[indexArg + 1]) || 0 : 0;
const useSample = process.argv.includes('--sample');
const renderCL = process.argv.includes('--cl');

const SAMPLE_CV = `PROFESSIONAL SUMMARY
Senior AI/ML Engineer with 6+ years of experience designing and deploying production machine learning systems. Specialized in NLP, recommendation engines, and real-time inference pipelines serving 10M+ daily requests. Proven track record of reducing model latency by 40% and increasing prediction accuracy by 15% through novel architecture design and systematic experimentation.

WORK EXPERIENCE

SENIOR ML ENGINEER | DataMind AI | Warsaw, Poland | 2022–Present
- Architected end-to-end MLOps pipeline processing 50TB+ daily, reducing model deployment time from 2 weeks to 4 hours using Kubernetes and Airflow
- Led team of 4 engineers building real-time recommendation system serving 12M users, achieving 23% CTR improvement over baseline
- Designed A/B testing framework with Bayesian statistical analysis, enabling data-driven feature rollout across 3 product lines
- Implemented distributed training infrastructure on AWS SageMaker, cutting GPU costs by 35% through spot instance orchestration
- Mentored 2 junior engineers through structured code review and weekly knowledge-sharing sessions

ML ENGINEER | TechFlow Solutions | Warsaw, Poland | 2020–2022
- Built NLP pipeline for automated document classification achieving 94% F1-score across 120+ document categories
- Developed custom transformer-based model for Polish language understanding, outperforming mBERT by 8% on internal benchmarks
- Optimized inference latency from 200ms to 45ms through model quantization, ONNX conversion, and batch prediction strategies
- Created data labeling platform with active learning, reducing annotation costs by 60% while maintaining quality thresholds

SOFTWARE ENGINEER | InnoSoft | Krakow, Poland | 2018–2020
- Developed RESTful microservices handling 5K+ RPS using Python/FastAPI with PostgreSQL and Redis caching layer
- Implemented CI/CD pipelines with GitHub Actions, achieving 99.2% deployment success rate across 15 microservices
- Built monitoring dashboards with Grafana and Prometheus, reducing MTTR from 45min to 12min

EDUCATION

M.Sc. Computer Science, Machine Learning | Warsaw University of Technology | 2016–2018
B.Sc. Computer Science | AGH University of Science and Technology | 2012–2016

PROJECTS

RecSys Engine | Python, PyTorch, Redis
- Open-source recommendation engine with collaborative filtering and content-based hybrid approach, 450+ GitHub stars

Polish NER Toolkit | Transformers, spaCy
- Named entity recognition for Polish legal documents, integrated by 3 law firms for contract analysis automation

MLOps Dashboard | React, FastAPI, Docker
- Internal tool for model versioning, experiment tracking, and automated performance regression detection

AutoML Pipeline | Scikit-learn, Optuna
- Automated hyperparameter tuning framework with early stopping and resource-aware scheduling

SKILLS
Python, PyTorch, TensorFlow, scikit-learn, Transformers, spaCy, SQL, PostgreSQL, Redis, Docker, Kubernetes, AWS, GCP, MLflow, Airflow, FastAPI, Git, Linux, Spark, Kafka

LANGUAGES
English (C1), Polish (native), German (B1)`;

const SAMPLE_CL = `Dear Hiring Team at DataMind AI,

The Senior ML Engineer position caught my attention because it directly aligns with my six years of building production machine learning systems — from NLP pipelines processing 120+ document categories to real-time recommendation engines serving millions of users daily. Your focus on MLOps infrastructure and team leadership mirrors exactly where my career has been heading.

At TechFlow Solutions, I built and optimized the NLP pipeline that became the backbone of our document classification product, achieving 94% F1-score and reducing inference latency from 200ms to 45ms through model quantization and ONNX conversion. More recently at InnoSoft, I designed the CI/CD infrastructure for 15 microservices and built monitoring dashboards that cut our mean time to recovery from 45 minutes to 12 minutes. These experiences taught me that production ML is as much about reliable infrastructure as it is about model accuracy.

What I find particularly compelling about this role is the emphasis on distributed training and cost optimization on AWS. I have hands-on experience with SageMaker spot instance orchestration and have contributed to open-source tooling for hyperparameter tuning with resource-aware scheduling. I would bring both the technical depth to architect scalable ML pipelines and the mentoring mindset to help grow your engineering team.

I'd welcome the chance to discuss how my background in production ML systems and infrastructure optimization could support your team's work on the recommendation platform.

Best regards,
Kamil Piorkowski`;

async function main() {
  mkdirSync(PREVIEW_DIR, { recursive: true });

  const prefix = renderCL ? 'cl-preview' : 'cv-preview';
  let text, profile, job, label;

  if (renderCL) {
    // Cover Letter mode
    if (useSample) {
      text = SAMPLE_CL;
      profile = { fullName: 'Kamil Piorkowski', email: 'kamil@example.com', location: 'Warsaw, Poland', title: 'Senior ML Engineer' };
      job = { title: 'Senior ML Engineer', company: 'DataMind AI' };
      label = 'Sample Cover Letter';
    } else {
      const queue = JSON.parse(readFileSync(join(ROOT, 'data', 'apply-queue.json'), 'utf-8')).queue;
      const entry = queue[queueIndex];
      if (!entry?.coverLetter) {
        console.error(`Entry ${queueIndex} has no coverLetter`);
        process.exit(1);
      }
      text = entry.coverLetter;
      profile = entry.profile || {};
      job = { title: entry.jobTitle, company: entry.company || '' };
      label = `CL: ${entry.jobTitle} (${entry.portal})`;
    }
  } else {
    // CV mode
    if (useSample) {
      text = SAMPLE_CV;
      profile = { fullName: 'Kamil Piorkowski' };
      label = 'Sample CV (rich content)';
    } else {
      const queue = JSON.parse(readFileSync(join(ROOT, 'data', 'apply-queue.json'), 'utf-8')).queue;
      if (!queue.length) { console.error('No entries in apply-queue.json'); process.exit(1); }
      const entry = queue[queueIndex];
      if (!entry?.cvText) { console.error(`Entry ${queueIndex} has no cvText`); process.exit(1); }
      text = entry.cvText;
      profile = entry.profile || {};
      label = `${entry.jobTitle} (${entry.portal})`;
    }
  }

  console.log(`Rendering ${renderCL ? 'Cover Letter' : 'CV'} for: ${label}`);
  console.log(`Text length: ${text.length} chars`);

  // Render to HTML
  const html = renderCL
    ? coverLetterToHtml(text, profile, job)
    : cvTextToHtml(text, profile);

  writeFileSync(join(PREVIEW_DIR, `${prefix}.html`), html);
  console.log(`Saved: ${join(PREVIEW_DIR, `${prefix}.html`)}`);

  // Launch Puppeteer, render PDF + PNG
  let browser;
  try {
    const launched = await launchForPdf();
    browser = launched.browser;
    const page = launched.page;

    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf(PDF_OPTIONS);
    const pdfPath = join(PREVIEW_DIR, `${prefix}.pdf`);
    writeFileSync(pdfPath, pdfBuffer);
    console.log(`Saved: ${pdfPath}`);

    await page.setViewport({ width: 794, height: 1123 });
    const pngBuffer = await page.screenshot({ fullPage: true, type: 'png' });
    const pngPath = join(PREVIEW_DIR, `${prefix}.png`);
    writeFileSync(pngPath, pngBuffer);
    console.log(`Saved: ${pngPath}`);

    console.log(`\nDone. Open ${prefix}.png to review visuals.`);
  } finally {
    if (browser) await browser.close();
  }
}

main().catch(err => { console.error(err); process.exit(1); });

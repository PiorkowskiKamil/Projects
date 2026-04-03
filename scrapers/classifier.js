// Semantic job classifier — uses Claude Haiku to classify borderline jobs
// that keyword matching couldn't confidently identify as AI-related.
//
// Two-tier approach:
//   1. isAIJob() handles obvious matches (free, instant)
//   2. This module handles the "maybe" pile (batched LLM calls, cached)

import 'dotenv/config';
import Anthropic from '@anthropic-ai/sdk';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CACHE_PATH = join(__dirname, '..', 'data', 'classification-cache.json');

const BATCH_SIZE = 25;
const CACHE_TTL_DAYS = 14;
const DELAY_BETWEEN_BATCHES_MS = 500;

const client = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

const SYSTEM_PROMPT = `You are a job relevance classifier for an AI/ML job search system. The user is an ML Engineer in Warsaw looking for roles where AI, machine learning, or data science is a primary responsibility.

RELEVANT (return true):
- Roles where AI/ML is a core responsibility: ML Engineer, Data Scientist, AI Researcher, NLP Engineer, Computer Vision Engineer, MLOps Engineer, Prompt Engineer, AI Developer, AI Trainer, AI Consultant
- Applied science roles: Applied Scientist, Research Scientist (ML/AI focus), Robotics Engineer (with ML/perception)
- Data roles with ML focus: Data Engineer building ML pipelines/feature stores, Analytics Engineer using predictive models, Decision Scientist
- Automation roles with AI: Intelligent automation, AI-driven process automation, conversational AI
- AI-adjacent leadership: AI Product Manager, Head of Data Science, ML Team Lead

NOT RELEVANT (return false):
- Generic software engineering without ML focus: Frontend Developer, Backend Developer, Full-stack Developer, Mobile Developer
- Pure infrastructure: DevOps Engineer (no ML), System Administrator, Network Engineer, Cloud Engineer (no ML)
- Non-technical: Sales, HR, Marketing, Finance, Legal, Recruiter
- QA/Testing without AI focus, generic Project Manager, Scrum Master
- Pure BI/reporting without predictive modeling
- RPA roles using only rule-based automation (no ML/AI component)

EDGE CASES — use the description and skills to decide:
- "Python Developer" → relevant ONLY if description mentions ML, models, data science, or AI
- "Data Engineer" → relevant if mentions ML pipelines, feature stores, model serving; not relevant if purely ETL/warehousing
- "Research Scientist" → relevant if ML/AI/statistics focus; not relevant if pure physics/biology/chemistry
- "Automation Engineer" → relevant if mentions intelligent/cognitive/AI automation; not relevant if only Selenium/CI-CD

Return ONLY a valid JSON array with no extra text: [{"id": 0, "relevant": true, "confidence": 0.85}, ...]
Each object must have: "id" (integer index from the input), "relevant" (boolean), "confidence" (float 0.0-1.0).
Use confidence > 0.8 for clear matches, 0.5-0.8 for edge cases, < 0.5 for likely irrelevant.`;

// ── Cache management ─────────────────────────────────────────

function loadCache() {
  if (!existsSync(CACHE_PATH)) return {};
  try {
    return JSON.parse(readFileSync(CACHE_PATH, 'utf-8'));
  } catch { return {}; }
}

function saveCache(cache) {
  writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2));
}

function cacheKey(job) {
  const title = (job.title || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  const company = (job.company || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  return `${title}||${company}`;
}

function isCacheValid(entry) {
  if (!entry || !entry.classifiedAt) return false;
  const age = (Date.now() - new Date(entry.classifiedAt).getTime()) / (1000 * 60 * 60 * 24);
  return age < CACHE_TTL_DAYS;
}

// ── Format jobs for the LLM prompt ──────────────────────────

function formatJobForPrompt(job, index) {
  const skills = (job.skills || [])
    .map(s => typeof s === 'string' ? s : s.name || '')
    .filter(Boolean)
    .slice(0, 10)
    .join(', ');
  const desc = (job.description || '').slice(0, 200).replace(/\n/g, ' ');
  return `${index}: Title: "${job.title}" | Company: "${job.company}" | Skills: ${skills || 'none listed'} | Desc: "${desc || 'none'}"`;
}

// ── Classify a single batch via Haiku ───────────────────────

async function classifyBatch(jobs, batchIndex) {
  const lines = jobs.map((job, i) => formatJobForPrompt(job, i));
  const userMessage = `Classify these ${jobs.length} jobs. For each, return {"id": <index>, "relevant": true/false, "confidence": 0.0-1.0}.\n\n${lines.join('\n')}`;

  try {
    const response = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userMessage }]
    });

    const text = response.content[0]?.text || '';
    // Extract JSON array from response (handle possible markdown wrapping)
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      console.warn(`[classifier] Batch ${batchIndex}: Could not parse JSON from response`);
      return null;
    }

    const parsed = JSON.parse(jsonMatch[0]);
    if (!Array.isArray(parsed)) return null;
    return parsed;
  } catch (err) {
    console.error(`[classifier] Batch ${batchIndex} API error:`, err.message);
    return null;
  }
}

// ── Main export: classify an array of jobs ──────────────────

/**
 * Classify jobs that keyword matching couldn't identify.
 * Uses Claude Haiku in batches with caching.
 *
 * @param {Array} jobs — jobs with _needsClassification: true
 * @returns {{ kept: Array, discarded: Array }}
 */
export async function classifyJobs(jobs) {
  if (!jobs.length) return { kept: [], discarded: [] };

  // No API key — graceful degradation: keep everything
  if (!client) {
    console.log(`[classifier] No ANTHROPIC_API_KEY — keeping all ${jobs.length} candidate jobs unfiltered`);
    return { kept: jobs, discarded: [] };
  }

  console.log(`[classifier] Classifying ${jobs.length} candidate jobs via Haiku...`);

  const cache = loadCache();
  const kept = [];
  const discarded = [];
  const needsLLM = [];

  // Check cache first
  for (const job of jobs) {
    const key = cacheKey(job);
    const cached = cache[key];
    if (cached && isCacheValid(cached)) {
      if (cached.relevant) {
        kept.push(job);
      } else {
        discarded.push(job);
      }
    } else {
      needsLLM.push(job);
    }
  }

  if (needsLLM.length === 0) {
    console.log(`[classifier] All ${jobs.length} jobs resolved from cache (${kept.length} kept, ${discarded.length} discarded)`);
    return { kept, discarded };
  }

  console.log(`[classifier] Cache: ${jobs.length - needsLLM.length} hits, ${needsLLM.length} need LLM classification`);

  // Process in batches
  const batches = [];
  for (let i = 0; i < needsLLM.length; i += BATCH_SIZE) {
    batches.push(needsLLM.slice(i, i + BATCH_SIZE));
  }

  let llmClassified = 0;
  let llmFailed = 0;

  for (let b = 0; b < batches.length; b++) {
    const batch = batches[b];
    const results = await classifyBatch(batch, b + 1);

    if (results) {
      for (const result of results) {
        const job = batch[result.id];
        if (!job) continue;

        const key = cacheKey(job);
        const isRelevant = result.relevant && result.confidence >= 0.6;

        // Update cache
        cache[key] = {
          relevant: isRelevant,
          confidence: result.confidence,
          method: 'llm',
          classifiedAt: new Date().toISOString()
        };

        if (isRelevant) {
          kept.push(job);
        } else {
          discarded.push(job);
        }
        llmClassified++;
      }

      // Handle jobs in the batch that weren't in the LLM response (hallucination/missing)
      for (let i = 0; i < batch.length; i++) {
        const wasClassified = results.some(r => r.id === i);
        if (!wasClassified) {
          // Conservative: keep unclassified jobs
          kept.push(batch[i]);
          llmFailed++;
        }
      }
    } else {
      // Entire batch failed — keep all (false positives > missed opportunities)
      for (const job of batch) {
        kept.push(job);
        llmFailed++;
      }
    }

    // Small delay between batches to be kind to the API
    if (b < batches.length - 1) {
      await new Promise(r => setTimeout(r, DELAY_BETWEEN_BATCHES_MS));
    }
  }

  // Save updated cache
  saveCache(cache);

  console.log(`[classifier] Done — ${kept.length} kept, ${discarded.length} discarded (${llmClassified} LLM-classified, ${llmFailed} fallback-kept)`);
  return { kept, discarded };
}

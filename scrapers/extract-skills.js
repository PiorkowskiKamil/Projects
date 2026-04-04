// Shared skill extraction utility — scans job descriptions for known skills
// Uses skill-clusters.json (937 known skills + synonyms)
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let _skillMap = null; // cached: synonym → canonical name

function loadSkillMap() {
  if (_skillMap) return _skillMap;
  const raw = readFileSync(join(__dirname, '..', 'data', 'skill-clusters.json'), 'utf-8');
  const { clusters } = JSON.parse(raw);
  _skillMap = new Map();
  for (const [canonical, synonyms] of Object.entries(clusters)) {
    for (const syn of synonyms) {
      _skillMap.set(syn.toLowerCase(), canonical);
    }
    // Also add the canonical name itself if not already covered
    if (!_skillMap.has(canonical.toLowerCase())) {
      _skillMap.set(canonical.toLowerCase(), canonical);
    }
  }
  return _skillMap;
}

/**
 * Extract skills from a text description using word-boundary regex matching.
 * @param {string} text - Job description or snippet to scan
 * @returns {Array<{name: string, level: null}>} Matched skills (deduplicated by canonical name)
 */
export function extractSkills(text) {
  if (!text || typeof text !== 'string') return [];
  const skillMap = loadSkillMap();
  const lowerText = text.toLowerCase();
  const matched = new Map(); // canonical → true (dedup)

  for (const [synonym, canonical] of skillMap) {
    if (matched.has(canonical)) continue;
    // Escape special regex chars in the synonym
    const escaped = synonym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Word-boundary match (case-insensitive)
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(lowerText)) {
      matched.set(canonical, true);
    }
  }

  return Array.from(matched.keys()).map(name => ({ name, level: null }));
}

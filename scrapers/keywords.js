// Centralised AI keyword list — single source of truth for all scrapers
// All scrapers import isAIJob() from here instead of defining their own

export const AI_KEYWORDS = [
  // Core AI/ML
  'ai', 'artificial intelligence', 'machine learning', 'ml', 'deep learning',
  'nlp', 'natural language', 'computer vision', 'llm', 'gpt', 'prompt',
  'data scientist', 'data science', 'mlops', 'neural', 'generative', 'rag',

  // Frameworks & libraries
  'langchain', 'pytorch', 'tensorflow', 'transformers', 'hugging face',
  'huggingface', 'scikit-learn', 'keras', 'spacy', 'fastai',

  // Specific tools & platforms
  'claude', 'anthropic', 'gemini', 'copilot', 'openai', 'chatgpt',
  'stable diffusion', 'midjourney', 'vertex ai', 'azure openai',
  'amazon bedrock', 'sagemaker',

  // Techniques & concepts
  'embeddings', 'vector database', 'fine-tuning', 'fine tuning', 'finetuning',
  'bert', 'nlu', 'semantic search', 'reinforcement learning',
  'prompt engineering', 'retrieval augmented', 'knowledge graph',
  'text generation', 'speech recognition', 'image recognition',
  'object detection', 'sentiment analysis', 'named entity',

  // Role titles (important for job title matching)
  'prompt engineer', 'ai support', 'ai operations', 'ai assistant',
  'ai trainer', 'ai engineer', 'ml engineer', 'ai developer',
  'ai specialist', 'ai analyst', 'ai consultant',

  // Broader terms (fallback safety net — higher false-positive risk,
  // but catches AI-adjacent roles when LLM classifier is unavailable)
  'data engineer', 'automation engineer', 'predictive analytics',
  'applied scientist', 'research scientist', 'decision science',
  'intelligent automation', 'feature engineering', 'recommendation system',
  'robotics engineer',
];

/**
 * Check if a job listing is AI-related based on title, skills, and description.
 * Accepts any combination of arguments — missing fields are safely ignored.
 *
 * @param {string} title - Job title
 * @param {string|string[]} skills - Skills array or string
 * @param {string} description - Job description text
 * @returns {boolean}
 */
export function isAIJob(title, skills = [], description = '') {
  const skillsArr = Array.isArray(skills) ? skills : [skills];
  const skillNames = skillsArr.map(s => typeof s === 'string' ? s : (s.name || ''));
  const text = [title, description, ...skillNames].join(' ').toLowerCase();
  return AI_KEYWORDS.some(kw => {
    // Short keywords (ai, ml, nlp, llm, gpt, rag, nlu) use word boundaries
    // to avoid false positives like 'email' matching 'ai'
    if (kw.length <= 3) return new RegExp(`\\b${kw}\\b`, 'i').test(text);
    return text.includes(kw);
  });
}

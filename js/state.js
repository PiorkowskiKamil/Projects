// ── Global state & persistence ─────────────────────────────────

// Theme (load early to prevent flash)
(function initTheme() {
  const saved = localStorage.getItem('theme');
  if (saved) document.documentElement.dataset.theme = saved;
})();

let jobs = [];
let runs = [];
let bookmarks = new Set();
let profile = {};
let genLanguage = 'en';
let aiSkillClusters = null;
let visibleCount = 50;
let currentView = 'table';

const STORAGE_KEY = 'ai-job-hunter';

const DEFAULT_PROFILE = {
  name: 'Jan Kowalski',
  title: 'ML Engineer',
  skills: [
    { name: 'Python', level: 'expert' }, { name: 'AI', level: 'proficient' }, { name: 'PyTorch', level: 'proficient' }, { name: 'TensorFlow', level: 'proficient' },
    { name: 'NLP', level: 'proficient' }, { name: 'LLM', level: 'proficient' }, { name: 'RAG', level: 'familiar' },
    { name: 'SQL', level: 'proficient' }, { name: 'Docker', level: 'familiar' }, { name: 'Kubernetes', level: 'familiar' },
    { name: 'AWS', level: 'familiar' }, { name: 'MLOps', level: 'familiar' }, { name: 'Scikit-learn', level: 'proficient' }, { name: 'Pandas', level: 'proficient' }
  ],
  experience: 'mid',
  preferredType: 'hybrid',
  minSalary: 18000,
  summary: 'Machine Learning Engineer with 3 years of experience building NLP pipelines and deploying models to production. Worked on recommendation systems, search ranking, and LLM-powered features. Comfortable with full ML lifecycle from data exploration to model serving. Looking for a team pushing the boundaries of generative AI in Warsaw.',
  workHistory: [
    { title: 'IT Helpdesk Specialist', company: '', from: '', to: 'Present', description: 'First and second line IT support, Active Directory, PowerShell scripting, troubleshooting hardware and software issues.' }
  ],
  education: [],
  projects: [
    { name: 'Open Mind Property (Booking-to-Clean)', techStack: 'React Native, Expo, Node.js, SQLite, MCP', description: 'Full-stack cleaning business management app with 46 properties, role-based auth, iCal booking sync, route optimisation, multi-language support.', link: '' },
    { name: 'AI Job Hunter', techStack: 'Node.js, Express, Cheerio, vanilla JS', description: 'Job aggregator scraping 7 Polish job boards with match scoring, deduplication, and AI-powered CV/cover letter generation.', link: '' }
  ],
  certifications: [],
  languages: [
    { language: 'Polish', level: 'native' },
    { language: 'English', level: 'C2' }
  ],
  blockedCompanies: [],
  boostedCompanies: [],
  savedSearches: []
};

async function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    bookmarks = new Set(saved.bookmarks || []);

    let serverProfile = null;
    try {
      const r = await fetch('/api/profile');
      if (r.ok) serverProfile = await r.json();
    } catch { /* offline or missing — fall through */ }

    profile = { ...DEFAULT_PROFILE, ...(saved.profile || {}), ...(serverProfile || {}) };
    profile.skills = migrateSkills(profile.skills);
    if (saved.jobStates) {
      for (const job of jobs) {
        const s = saved.jobStates[job.id];
        if (s) {
          job.status = s.status || job.status;
          job.notes = s.notes || job.notes;
          if (s.appliedAt) job.appliedAt = s.appliedAt;
          if (s.appliedVia) job.appliedVia = s.appliedVia;
          if (s.followUpDate) job.followUpDate = s.followUpDate;
          if (s.interviewAt) job.interviewAt = s.interviewAt;
          if (s.rejectedAt) job.rejectedAt = s.rejectedAt;
          if (s.coverLetter) job.coverLetter = s.coverLetter;
          if (s.coverLetterLang) job.coverLetterLang = s.coverLetterLang;
          if (s.interviewPrep) job.interviewPrep = s.interviewPrep;
          if (s.generatedCV) job.generatedCV = s.generatedCV;
          if (s.generatedCVLang) job.generatedCVLang = s.generatedCVLang;
          if (s.generatedCVPdf) job.generatedCVPdf = s.generatedCVPdf;
        }
      }
    }
  } catch { /* ignore */ }
}

function saveState() {
  const jobStates = {};
  for (const job of jobs) {
    const state = { status: job.status, notes: job.notes };
    if (job.appliedAt) state.appliedAt = job.appliedAt;
    if (job.appliedVia) state.appliedVia = job.appliedVia;
    if (job.followUpDate) state.followUpDate = job.followUpDate;
    if (job.interviewAt) state.interviewAt = job.interviewAt;
    if (job.rejectedAt) state.rejectedAt = job.rejectedAt;
    if (job.coverLetter) state.coverLetter = job.coverLetter;
    if (job.coverLetterLang) state.coverLetterLang = job.coverLetterLang;
    if (job.interviewPrep) state.interviewPrep = job.interviewPrep;
    if (job.generatedCV) state.generatedCV = job.generatedCV;
    if (job.generatedCVLang) state.generatedCVLang = job.generatedCVLang;
    if (job.generatedCVPdf) state.generatedCVPdf = job.generatedCVPdf;
    jobStates[job.id] = state;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    bookmarks: [...bookmarks],
    jobStates,
    profile
  }));
}

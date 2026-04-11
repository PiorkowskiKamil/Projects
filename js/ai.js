// ── AI generation: cover letter, CV, interview prep ────────────

async function autoGenerateCL(job) {
  try {
    const res = await fetch('/api/generate-cover-letter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, job, language: genLanguage || 'en' })
    });
    if (res.ok) {
      const data = await res.json();
      job.coverLetter = data.coverLetter;
      if (data.tailoringNotes) job.clTailoringNotes = data.tailoringNotes;
      if (data.filenameSuggestion) job.clFilenameSuggestion = data.filenameSuggestion;
      saveState();
    }
  } catch { /* API unavailable — silent fail */ }
}

async function generateCoverLetter(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;

  const body = document.getElementById('coverLetterBody');
  body.innerHTML = `
    <h2>AI Cover Letter ${langToggleHTML()}</h2>
    <div class="cover-letter-meta">
      <strong>${esc(job.title)}</strong> at ${esc(job.company)}
    </div>
    <div class="generating-indicator">Generating tailored cover letter (${genLanguage.toUpperCase()})...</div>
  `;

  try {
    const res = await fetch('/api/generate-cover-letter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, job, language: genLanguage })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Server error' }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }

    const data = await res.json();
    job.coverLetter = data.coverLetter;
    job.coverLetterLang = genLanguage;
    if (data.tailoringNotes) job.clTailoringNotes = data.tailoringNotes;
    if (data.filenameSuggestion) job.clFilenameSuggestion = data.filenameSuggestion;
    saveState();
    renderCLOutput(job);
  } catch (err) {
    body.innerHTML = `
      <h2>AI Cover Letter</h2>
      <div class="error-message">Failed to generate: ${esc(err.message)}<br><small>Make sure the server is running and ANTHROPIC_API_KEY is set in .env</small></div>
      <div class="cover-letter-actions">
        <button class="btn-secondary" onclick="closeCoverLetterModal()">Close</button>
      </div>
    `;
  }
}

function copyCoverLetter() {
  const text = document.getElementById('coverLetterText').textContent;
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.querySelector('.cover-letter-actions .btn-primary');
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy to Clipboard'; }, 1500);
  });
}

function downloadCoverLetter(filename) {
  const text = document.getElementById('coverLetterText').textContent;
  const blob = new Blob([text], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function getReusableCLs(excludeJobId) {
  return jobs.filter(j => j.coverLetter && j.id !== excludeJobId).slice(0, 8);
}

function reuseCL(sourceJobId, targetJobId) {
  const source = jobs.find(j => j.id === sourceJobId);
  const target = jobs.find(j => j.id === targetJobId);
  if (!source?.coverLetter || !target) return;

  target.coverLetter = source.coverLetter;
  target.coverLetterLang = source.coverLetterLang;
  saveState();
  showToast(`Cover letter reused from "${source.title}" — no API cost`, 'success');
  renderCLOutput(target);
}

async function generateCV(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;

  const format = document.querySelector('#formatCards .cv-option-card.selected')?.dataset.value || 'chronological';
  const template = document.querySelector('#templateCards .cv-option-card.selected')?.dataset.value || 'classic';
  const iterations = parseInt(document.querySelector('#iterCards .cv-option-card.selected')?.dataset.iter || '2');
  const btn = document.getElementById('generateCVBtn');
  const output = document.getElementById('cvOutput');

  btn.disabled = true;
  btn.textContent = 'Generating...';
  output.innerHTML = '<div class="generating-indicator">Crafting your tailored CV + PDF...</div>';

  let prevScore = 0;

  try {
    const res = await fetch('/api/generate-cv-refined', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, job, format, language: genLanguage, jobId: job.id, template, iterations })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Server error' }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const data = JSON.parse(line.slice(6));

        if (data.type === 'progress') {
          const phase = data.phase === 'generating' ? `Generating CV (round ${data.iteration}/${data.total})...` :
                        data.phase === 'rating' ? `Rating CV (round ${data.iteration}/${data.total})...` :
                        data.phase === 'pdf' ? 'Generating PDF...' : 'Processing...';
          output.querySelector('.generating-indicator').textContent = phase;
        } else if (data.type === 'rating') {
          const delta = data.iteration > 1 ? ` (${data.overall > prevScore ? '+' : ''}${(data.overall - prevScore).toFixed(1)})` : '';
          output.querySelector('.generating-indicator').textContent =
            `Round ${data.iteration}: ${data.overall}/10${delta} — ${data.verdict}`;
          prevScore = data.overall;
        } else if (data.type === 'regression_reverted') {
          output.querySelector('.generating-indicator').textContent =
            `Iteration reverted — ${esc(data.criterion || 'score')} regressed`;
        } else if (data.type === 'complete') {
          job.generatedCV = data.cvText;
          job.generatedCVLang = genLanguage;
          job.generatedCVPdf = data.pdfPath;
          job.cvRatings = data.ratings;
          job.cvFinalScore = data.finalScore;
          job.cvIterations = iterations;
          saveState();
          openAICV(job.id);
        } else if (data.type === 'error') {
          throw new Error(data.error);
        }
      }
    }
  } catch (err) {
    output.innerHTML = `<div class="error-message">Failed to generate: ${esc(err.message)}<br><small>Make sure the server is running and ANTHROPIC_API_KEY is set in .env</small></div>`;
  }

  btn.disabled = false;
  btn.textContent = 'Generate CV';
}

function getReusableCVs(excludeJobId) {
  return jobs.filter(j => j.generatedCV && j.id !== excludeJobId).slice(0, 8);
}

function reuseCV(sourceJobId, targetJobId) {
  const source = jobs.find(j => j.id === sourceJobId);
  const target = jobs.find(j => j.id === targetJobId);
  if (!source?.generatedCV || !target) return;

  target.generatedCV = source.generatedCV;
  target.generatedCVLang = source.generatedCVLang;
  target.generatedCVPdf = source.generatedCVPdf;
  saveState();
  showToast(`CV reused from "${source.title}" — no API cost`, 'success');
  openAICV(targetJobId);
}

function selectCVOption(card, group) {
  const idMap = { format: 'formatCards', template: 'templateCards', iterCards: 'iterCards' };
  const containerId = idMap[group] || group;
  const container = document.getElementById(containerId);
  if (!container) return;
  container.querySelectorAll('.cv-option-card').forEach(c => c.classList.remove('selected'));
  card.classList.add('selected');
}

function copyCV() {
  const text = document.getElementById('cvText').textContent;
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.querySelector('#cvOutput .btn-primary');
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy to Clipboard'; }, 1500);
  });
}

function downloadCV(company) {
  const text = document.getElementById('cvText').textContent;
  const date = new Date().toISOString().slice(0, 10);
  const filename = `CV-${company.replace(/[^a-zA-Z0-9]/g, '-')}-${date}.txt`;
  const blob = new Blob([text], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function downloadCVPdf(jobId) {
  const job = jobs.find(j => j.id === jobId);
  if (!job?.generatedCVPdf) return;
  const link = document.createElement('a');
  link.href = job.generatedCVPdf;
  link.download = `CV-${(job.company || 'cv').replace(/[^a-zA-Z0-9]/g, '-')}-${new Date().toISOString().slice(0,10)}.pdf`;
  link.click();
}

async function generateInterviewPrep(id) {
  const job = jobs.find(j => j.id === id);
  if (!job) return;
  const prepEl = document.getElementById('modalPrepContent');
  if (prepEl) prepEl.innerHTML = '<div class="generating-indicator">Generating prep sheet...</div>';

  try {
    const res = await fetch('/api/generate-interview-prep', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, job })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      if (prepEl) prepEl.innerHTML = `<div class="error-message">${err.error || 'Failed to generate prep sheet'}</div>`;
      return;
    }
    const data = await res.json();
    job.interviewPrep = data.prep;
    saveState();
    if (prepEl) prepEl.innerHTML = `<div class="prep-content">${esc(data.prep).replace(/\n/g, '<br>')}</div>`;
  } catch (err) {
    if (prepEl) prepEl.innerHTML = `<div class="error-message">Server offline</div>`;
  }
}

import { jest } from '@jest/globals';

import {
  normalizeSalary,
  buildSalaryModel,
  addEstimatedSalary,
  SALARY_ESTIMATES,
} from '../scrape.js';

import { parseSalary } from '../scrapers/pracuj.js';
import { parseSalaryText } from '../scrapers/linkedin.js';
import { parseSalaryFromJob } from '../scrapers/indeed.js';
import { parseSalaryMoney } from '../scrapers/bulldogjob.js';

// ── parseSalary (pracuj.pl) ──────────────────────────────────

describe('parseSalary', () => {
  test('parses standard range with spaces', () => {
    const result = parseSalary('15 000–25 000 PLN');
    // After whitespace removal: "15000–25000PLN"
    expect(result.min).toBeGreaterThanOrEqual(15000);
    expect(result.max).toBeGreaterThanOrEqual(25000);
  });

  test('parses range with dash separator', () => {
    const result = parseSalary('8000-12000 PLN');
    expect(result.min).toBe(8000);
    expect(result.max).toBe(12000);
  });

  test('detects hourly rates (< 500) and converts to monthly (* 168)', () => {
    const result = parseSalary('80-120 PLN/h');
    expect(result.min).toBe(Math.round(80 * 168));
    expect(result.max).toBe(Math.round(120 * 168));
  });

  test('handles Polish decimal format with comma (e.g., "18,5")', () => {
    // "18,5-22,5" -> parsed as 18.5 and 22.5, rounded to integers first (19, 23),
    // then detected as hourly (< 500) and multiplied by 168
    const result = parseSalary('18,5-22,5 PLN');
    expect(result.min).toBe(Math.round(18.5) * 168);  // 19 * 168 = 3192
    expect(result.max).toBe(Math.round(22.5) * 168);  // 23 * 168 = 3864
  });

  test('handles comma as thousands separator (e.g., "12,000")', () => {
    const result = parseSalary('12,000-18,000 PLN');
    expect(result.min).toBe(12000);
    expect(result.max).toBe(18000);
  });

  test('returns null for null/undefined/empty input', () => {
    expect(parseSalary(null)).toEqual({ min: null, max: null });
    expect(parseSalary(undefined)).toEqual({ min: null, max: null });
    expect(parseSalary('')).toEqual({ min: null, max: null });
  });

  test('returns null for text without a numeric range', () => {
    expect(parseSalary('Competitive salary')).toEqual({ min: null, max: null });
    expect(parseSalary('Undisclosed')).toEqual({ min: null, max: null });
  });

  test('handles en-dash (–) separator', () => {
    const result = parseSalary('10000–15000 PLN');
    expect(result.min).toBe(10000);
    expect(result.max).toBe(15000);
  });

  test('handles "tys." (Polish thousands abbreviation)', () => {
    const result = parseSalary('12,5 - 18,5 tys. PLN brutto');
    expect(result.min).toBe(12500);
    expect(result.max).toBe(18500);
  });

  test('handles "tys." with whole numbers', () => {
    const result = parseSalary('15 - 25 tys. PLN');
    expect(result.min).toBe(15000);
    expect(result.max).toBe(25000);
  });

  // ── Edge cases ──

  test('converts day rates to monthly (* 21 working days)', () => {
    const result = parseSalary('500-800 PLN/dzień');
    expect(result.min).toBe(Math.round(500 * 21));
    expect(result.max).toBe(Math.round(800 * 21));
  });

  test('converts day rates with /day suffix', () => {
    const result = parseSalary('600-900 PLN/day');
    expect(result.min).toBe(Math.round(600 * 21));
    expect(result.max).toBe(Math.round(900 * 21));
  });

  test('handles "od" (from) prefix — min only', () => {
    const result = parseSalary('od 15 000 PLN');
    expect(result.min).toBe(15000);
    expect(result.max).toBeNull();
  });

  test('handles "do" (up to) prefix — max only', () => {
    const result = parseSalary('do 20 000 PLN');
    expect(result.min).toBeNull();
    expect(result.max).toBe(20000);
  });

  test('handles single value with "tys."', () => {
    const result = parseSalary('12,5 tys. PLN');
    expect(result.min).toBe(12500);
    expect(result.max).toBe(12500);
  });

  test('handles yearly rate with /rok', () => {
    const result = parseSalary('120 000 PLN/rok');
    expect(result.min).toBe(10000);
    expect(result.max).toBe(10000);
  });

  test('handles weird spacing around separator', () => {
    const result = parseSalary('15000  –  25000');
    expect(result.min).toBe(15000);
    expect(result.max).toBe(25000);
  });

  test('handles dots as thousands separators', () => {
    // "15.000 - 25.000 PLN" → whitespace stripped, letters stripped, dots stripped → "15000-25000"
    const result = parseSalary('15.000 - 25.000 PLN');
    expect(result.min).toBe(15000);
    expect(result.max).toBe(25000);
  });

  test('brutto/netto suffix does not affect parsing', () => {
    const brutto = parseSalary('15000-25000 PLN brutto');
    expect(brutto.min).toBe(15000);
    expect(brutto.max).toBe(25000);

    const netto = parseSalary('15000-25000 PLN netto');
    expect(netto.min).toBe(15000);
    expect(netto.max).toBe(25000);
  });

  test('handles "zł" currency symbol instead of PLN', () => {
    const result = parseSalary('15000-25000 zł');
    expect(result.min).toBe(15000);
    expect(result.max).toBe(25000);
  });
});

// ── normalizeSalary (scrape.js) ──────────────────────────────

describe('normalizeSalary', () => {
  test('converts hourly rates to monthly (< 500 threshold)', () => {
    const job = { salaryMin: 100, salaryMax: 150 };
    normalizeSalary(job);
    expect(job.salaryMin).toBe(Math.round(100 * 168));
    expect(job.salaryMax).toBe(Math.round(150 * 168));
  });

  test('does NOT convert values at 500 (boundary)', () => {
    const job = { salaryMin: 500, salaryMax: 800 };
    normalizeSalary(job);
    // 500 is NOT < 500, so no conversion
    expect(job.salaryMin).toBe(500);
    expect(job.salaryMax).toBe(800);
  });

  test('converts annual salary (> 100k) to monthly (/ 12)', () => {
    const job = { salaryMin: 180000, salaryMax: 300000 };
    normalizeSalary(job);
    expect(job.salaryMin).toBe(Math.round(180000 / 12));
    expect(job.salaryMax).toBe(Math.round(300000 / 12));
  });

  test('does NOT convert monthly salary in normal range', () => {
    const job = { salaryMin: 15000, salaryMax: 25000 };
    normalizeSalary(job);
    expect(job.salaryMin).toBe(15000);
    expect(job.salaryMax).toBe(25000);
  });

  test('does nothing when salaryMin or salaryMax is missing', () => {
    const jobNoMin = { salaryMax: 25000 };
    normalizeSalary(jobNoMin);
    expect(jobNoMin.salaryMax).toBe(25000);

    const jobNoMax = { salaryMin: 15000 };
    normalizeSalary(jobNoMax);
    expect(jobNoMax.salaryMin).toBe(15000);

    const jobNone = {};
    normalizeSalary(jobNone);
    expect(jobNone.salaryMin).toBeUndefined();
    expect(jobNone.salaryMax).toBeUndefined();
  });

  test('handles null salary values without crashing', () => {
    const job = { salaryMin: null, salaryMax: null };
    normalizeSalary(job);
    expect(job.salaryMin).toBeNull();
    expect(job.salaryMax).toBeNull();
  });
});

// ── buildSalaryModel ─────────────────────────────────────────

describe('buildSalaryModel', () => {
  test('returns empty model when fewer than 5 data points per level', () => {
    const jobs = [
      { experience: 'mid', salaryMin: 15000, salaryMax: 25000 },
      { experience: 'mid', salaryMin: 16000, salaryMax: 26000 },
    ];
    const model = buildSalaryModel(jobs);
    expect(model).toEqual({});
  });

  test('builds model when 5+ data points exist for a level', () => {
    const jobs = Array.from({ length: 10 }, (_, i) => ({
      experience: 'mid',
      salaryMin: 15000 + i * 1000,
      salaryMax: 25000 + i * 1000,
    }));
    const model = buildSalaryModel(jobs);
    expect(model.mid).toBeDefined();
    expect(model.mid.min).toBeGreaterThan(0);
    expect(model.mid.max).toBeGreaterThan(model.mid.min);
  });

  test('ignores jobs without salary data', () => {
    const jobs = [
      { experience: 'mid', salaryMin: null, salaryMax: null },
      { experience: 'mid' },
      ...Array.from({ length: 5 }, () => ({
        experience: 'mid', salaryMin: 15000, salaryMax: 25000,
      })),
    ];
    const model = buildSalaryModel(jobs);
    expect(model.mid).toBeDefined();
  });
});

// ── addEstimatedSalary ───────────────────────────────────────

describe('addEstimatedSalary', () => {
  test('adds estimate when job has no salary', () => {
    const job = { experience: 'mid' };
    addEstimatedSalary(job, {});
    expect(job.salaryEstMin).toBe(SALARY_ESTIMATES.mid.min);
    expect(job.salaryEstMax).toBe(SALARY_ESTIMATES.mid.max);
  });

  test('uses model estimate when available', () => {
    const job = { experience: 'mid' };
    const model = { mid: { min: 20000, max: 30000 } };
    addEstimatedSalary(job, model);
    expect(job.salaryEstMin).toBe(20000);
    expect(job.salaryEstMax).toBe(30000);
  });

  test('does NOT add estimate when job already has salary', () => {
    const job = { experience: 'mid', salaryMin: 18000, salaryMax: 28000 };
    addEstimatedSalary(job, {});
    expect(job.salaryEstMin).toBeUndefined();
    expect(job.salaryEstMax).toBeUndefined();
  });

  test('falls back to SALARY_ESTIMATES.mid for unknown experience', () => {
    const job = { experience: 'unknown_level' };
    addEstimatedSalary(job, {});
    expect(job.salaryEstMin).toBe(SALARY_ESTIMATES.mid.min);
    expect(job.salaryEstMax).toBe(SALARY_ESTIMATES.mid.max);
  });
});

// ── parseSalaryText (linkedin) ──────────────────────────────

describe('parseSalaryText (LinkedIn)', () => {
  test('parses PLN monthly range with spaces', () => {
    const result = parseSalaryText('15 000 – 25 000 PLN/miesiąc');
    expect(result.min).toBe(15000);
    expect(result.max).toBe(25000);
  });

  test('converts annual USD salary to monthly', () => {
    const result = parseSalaryText('$80,000 - $120,000/yr');
    expect(result.min).toBe(Math.round(80000 / 12));
    expect(result.max).toBe(Math.round(120000 / 12));
  });

  test('converts hourly PLN rates to monthly (* 168)', () => {
    const result = parseSalaryText('80-120 PLN/h');
    expect(result.min).toBe(Math.round(80 * 168));
    expect(result.max).toBe(Math.round(120 * 168));
  });

  test('handles "do" (up to) — max only', () => {
    const result = parseSalaryText('do 20 000 PLN');
    expect(result.min).toBeNull();
    expect(result.max).toBe(20000);
  });

  test('returns null for null/undefined/empty input', () => {
    expect(parseSalaryText(null)).toEqual({ min: null, max: null });
    expect(parseSalaryText(undefined)).toEqual({ min: null, max: null });
    expect(parseSalaryText('')).toEqual({ min: null, max: null });
  });

  test('handles "tys." (Polish thousands abbreviation)', () => {
    const result = parseSalaryText('8 tys. – 12 tys. PLN');
    expect(result.min).toBe(8000);
    expect(result.max).toBe(12000);
  });

  test('converts day rates to monthly (* 21)', () => {
    const result = parseSalaryText('500-800 PLN/dzień');
    expect(result.min).toBe(Math.round(500 * 21));
    expect(result.max).toBe(Math.round(800 * 21));
  });
});

// ── parseSalaryFromJob (indeed.js) ───────────────────────────

describe('parseSalaryFromJob', () => {
  test('passes through structured extractedSalary with monthly type', () => {
    const result = parseSalaryFromJob({
      extractedSalary: { min: 15000, max: 25000, type: 'monthly' },
    });
    expect(result.min).toBe(15000);
    expect(result.max).toBe(25000);
  });

  test('converts annual extractedSalary to monthly (/ 12)', () => {
    const result = parseSalaryFromJob({
      extractedSalary: { min: 180000, max: 300000, type: 'yearly' },
    });
    expect(result.min).toBe(Math.round(180000 / 12));
    expect(result.max).toBe(Math.round(300000 / 12));
  });

  test('converts hourly extractedSalary to monthly (* 168)', () => {
    const result = parseSalaryFromJob({
      extractedSalary: { min: 100, max: 150, type: 'hourly' },
    });
    expect(result.min).toBe(Math.round(100 * 168));
    expect(result.max).toBe(Math.round(150 * 168));
  });

  test('detects disguised annual — monthly type but values > 100k', () => {
    const result = parseSalaryFromJob({
      extractedSalary: { min: 180000, max: 300000, type: 'monthly' },
    });
    expect(result.min).toBe(Math.round(180000 / 12));
    expect(result.max).toBe(Math.round(300000 / 12));
  });

  test('falls back to salarySnippet text string', () => {
    const result = parseSalaryFromJob({
      salarySnippet: '15 000–25 000 PLN',
    });
    expect(result.min).toBe(15000);
    expect(result.max).toBe(25000);
  });

  test('extracts .text from salarySnippet object', () => {
    const result = parseSalaryFromJob({
      salarySnippet: { currency: 'PLN', text: '15000-25000' },
    });
    expect(result.min).toBe(15000);
    expect(result.max).toBe(25000);
  });

  test('returns nulls when no salary data present', () => {
    expect(parseSalaryFromJob({})).toEqual({ min: null, max: null });
  });

  test('returns nulls for empty extractedSalary', () => {
    expect(parseSalaryFromJob({ extractedSalary: {} })).toEqual({ min: null, max: null });
  });

  test('handles extractedSalary with only min', () => {
    const result = parseSalaryFromJob({
      extractedSalary: { min: 15000, max: null, type: 'monthly' },
    });
    expect(result.min).toBe(15000);
    expect(result.max).toBeNull();
  });

  test('handles extractedSalary with only max', () => {
    const result = parseSalaryFromJob({
      extractedSalary: { min: null, max: 25000, type: 'monthly' },
    });
    expect(result.min).toBeNull();
    expect(result.max).toBe(25000);
  });

  test('converts daily extractedSalary to monthly (* 21)', () => {
    const result = parseSalaryFromJob({
      extractedSalary: { min: 500, max: 800, type: 'daily' },
    });
    expect(result.min).toBe(Math.round(500 * 21));
    expect(result.max).toBe(Math.round(800 * 21));
  });

  test('converts day rate from snippet text', () => {
    const result = parseSalaryFromJob({
      salarySnippet: '500-800 PLN/dzień',
    });
    expect(result.min).toBe(Math.round(500 * 21));
    expect(result.max).toBe(Math.round(800 * 21));
  });
});

// ── parseSalaryMoney (bulldogjob.js) ─────────────────────────

describe('parseSalaryMoney', () => {
  test('parses range with spaces "28 000 - 32 000"', () => {
    const result = parseSalaryMoney('28 000 - 32 000');
    expect(result.min).toBe(28000);
    expect(result.max).toBe(32000);
  });

  test('parses compact range "15000-20000"', () => {
    const result = parseSalaryMoney('15000-20000');
    expect(result.min).toBe(15000);
    expect(result.max).toBe(20000);
  });

  test('parses single value "25000"', () => {
    const result = parseSalaryMoney('25000');
    expect(result.min).toBe(25000);
    expect(result.max).toBe(25000);
  });

  test('returns nulls for null input', () => {
    expect(parseSalaryMoney(null)).toEqual({ min: null, max: null });
  });

  test('returns nulls for undefined input', () => {
    expect(parseSalaryMoney(undefined)).toEqual({ min: null, max: null });
  });

  test('returns nulls for empty string', () => {
    expect(parseSalaryMoney('')).toEqual({ min: null, max: null });
  });

  test('returns nulls for non-numeric string "abc"', () => {
    expect(parseSalaryMoney('abc')).toEqual({ min: null, max: null });
  });
});

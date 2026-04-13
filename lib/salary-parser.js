// Unified salary text parser — single source of truth for all scrapers + server
// Handles Polish salary formats: PLN, tys., zł, hourly/daily/annual conversions

export function parseSalaryText(salaryText) {
  if (!salaryText) return { min: null, max: null };

  // Detect modifiers before stripping text
  const hasTys = /tys\.?/i.test(salaryText);
  const isAnnual = /\/(yr|year|rok|rocznie|annual)/i.test(salaryText);
  const isHourly = /\/(h|hr|hour|godz)/i.test(salaryText);
  const isDaily = /\/(d|day|dzie[ńn]|dnia)/i.test(salaryText);

  // Strip whitespace, currency symbols, unit words, and stray dots
  const cleaned = salaryText
    .replace(/\s/g, '')
    .replace(/[zł$€£]/g, '')
    .replace(/tys\.?/gi, 'tys')
    .replace(/[a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ]+/g, '')
    .replace(/\./g, '');

  function parseNum(str) {
    const parts = str.split(',');
    if (parts.length === 1) return parseFloat(parts[0]);
    // Comma as thousands separator: "12,000" → 3-digit last part
    if (parts[parts.length - 1].length === 3 && parts.length <= 3) {
      return parseFloat(parts.join(''));
    }
    // Comma as decimal: "18,5" → "18.5"
    return parseFloat(parts.join('.'));
  }

  function applyConversions(min, max) {
    if (hasTys) { min = Math.round(min * 1000); max = Math.round(max * 1000); }
    else { min = Math.round(min); max = Math.round(max); }

    if (isHourly || (min < 500 && max < 500)) {
      min = Math.round(min * 168);
      max = Math.round(max * 168);
    }
    if (isDaily) { min = Math.round(min * 21); max = Math.round(max * 21); }
    if (isAnnual) { min = Math.round(min / 12); max = Math.round(max / 12); }

    // Swap if min > max
    if (min > max) { const tmp = min; min = max; max = tmp; }

    return { min, max };
  }

  // Range: two numbers separated by –, -, or ~
  const rangeMatch = cleaned.match(/([\d,]+)[–\-~]([\d,]+)/);
  if (rangeMatch) {
    const min = parseNum(rangeMatch[1]);
    const max = parseNum(rangeMatch[2]);
    return applyConversions(min, max);
  }

  // Single value
  const singleMatch = cleaned.match(/([\d,]+)/);
  if (singleMatch) {
    let val = parseNum(singleMatch[1]);
    if (hasTys) val *= 1000;
    val = Math.round(val);
    if (isHourly || val < 500) val = Math.round(val * 168);
    if (isDaily) val = Math.round(val * 21);
    if (isAnnual) val = Math.round(val / 12);

    const isDo = /\bdo\b/i.test(salaryText);
    const isOd = /\bod\b/i.test(salaryText);
    if (isDo) return { min: null, max: val };
    if (isOd) return { min: val, max: null };
    return { min: val, max: val };
  }

  return { min: null, max: null };
}

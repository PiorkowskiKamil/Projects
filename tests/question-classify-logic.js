/**
 * Pure question classification logic extracted from appliers/base.js for unit testing.
 *
 * Mirrors:
 *   BaseApplier._classifyQuestionType()  base.js ~308
 *   BaseApplier._inferProfileSection()   base.js ~320
 *
 * Any change to those methods in base.js must be mirrored here.
 */

export function classifyQuestionType(field) {
  if (field.type === 'select') return 'select';
  if (field.type === 'radio') return 'radio';
  if (field.type === 'checkbox') return 'checkbox';
  if (field.type === 'date') return 'date';
  if (field.type === 'number' || field.type === 'tel') return 'numeric';
  const label = (field.label || '').toLowerCase();
  if (/salary|wynagrodzeni|rate|stawka|year.*exp|lat.*do/.test(label)) return 'numeric';
  return 'text';
}

export function inferProfileSection(field) {
  const label = (field.label || '').toLowerCase();
  if (/name|imię|nazwisko|first|last|email|phone|tel|adres|address|city|miasto/.test(label)) return 'personal_info';
  if (/salary|wynagrodzeni|rate|stawka/.test(label)) return 'salary';
  if (/language|język/.test(label)) return 'languages';
  if (/education|wykształcen|degree|uczelnia|school/.test(label)) return 'education';
  if (/certif|certyfikat/.test(label)) return 'certifications';
  if (/project|projekt/.test(label)) return 'projects';
  if (/skill|umiej|tech|stack/.test(label)) return 'skills';
  if (/available|dostępn|start|notice|wypowiedzeni/.test(label)) return 'availability';
  if (/authoriz|uprawni|visa|permit|work permit|pozwolenie/.test(label)) return 'legal';
  if (/experience|doświadcz|year.*work|seniority/.test(label)) return 'experience';
  return null;
}

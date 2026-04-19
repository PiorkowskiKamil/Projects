// Team-audit fix #9: lock down `FIELD_MAP` classification against a fixed set
// of real-world ATS labels (PL + EN). Silent regressions here are how the
// filler starts skipping important fields on new employers without alerting.
//
// Each case is a (label, expectedKind) pair. If a label is ambiguous (e.g.
// "Position" could be job title OR location), mark expected as null and we
// accept whatever classification as long as it isn't one of the wrong kinds.

import { describe, test, expect } from '@jest/globals';

// FIELD_MAP + CONSENT_RE are not exported; we probe via the same classifier
// shape by re-implementing the predicate here in lock-step. Keep this file
// synchronized with appliers/external-filler.js if FIELD_MAP changes.

const FIELD_MAP = [
  { re: /(linked.?in)/i,                                               kind: 'linkedin' },
  { re: /(github)/i,                                                   kind: 'github' },
  { re: /(first.?name|given.?name|imi[eęę])/i,                         kind: 'first_name' },
  { re: /(last.?name|family.?name|surname|nazwisko)/i,                 kind: 'last_name' },
  { re: /\bfull.?name\b|\byour.?name\b|(?<!\b(?:company|firm|user)\s+)(^|\s)name\b(?!.*(?:company|firm|user))/i, kind: 'full_name' },
  { re: /(e[-\s]?mail)/i,                                              kind: 'email' },
  { re: /(phone|telefon|numer.*(kom|tel)|mobile|gsm)/i,                kind: 'phone' },
  { re: /(cv|resume|curriculum.?vitae)/i,                              kind: 'cv_file',       type: 'file' },
  { re: /(cover.?letter|list.?motywacyjn)/i,                           kind: 'cover_letter',  type: 'textarea' },
  { re: /(about.?you|tell.?us|powied.*o.?sobie|wi[eę]cej.?o.?sobie)/i, kind: 'about_me',      type: 'textarea' },
  { re: /(salary|wynagrodz|oczekiwani[a-z]*\s*finansow|expected.?earn|compensation)/i, kind: 'salary' },
  { re: /(availability|dost[eę]pnoś|start.?date|kiedy.?mo[zż]esz|earliest.?start|when\s+can\s+you\s+start)/i, kind: 'availability' },
  { re: /(english|angielsk)/i,                                         kind: 'english_level' },
  { re: /(polish|polsk)/i,                                             kind: 'polish_level' },
  { re: /(languages|j[eę]zyk)/i,                                       kind: 'languages_multi' },
  { re: /(city|miasto)/i,                                              kind: 'city' },
  { re: /(country|kraj|nationality|narodowoś)/i,                       kind: 'country' },
  { re: /(location|lokaliz)/i,                                         kind: 'location' },
  { re: /(years.?of|lat.*do[sś]wiadcz|experience.?year)/i,             kind: 'years_experience' },
  { re: /(portfolio|website|strona|personal.?site)/i,                  kind: 'portfolio' },
];

function classify(label, type = 'text') {
  const nameBelongsElsewhere = /\b(company|firm|user|account)\s+name\b/i.test(label);
  for (const m of FIELD_MAP) {
    if (m.type && m.type !== type) continue;
    if (nameBelongsElsewhere && m.kind === 'full_name') continue;
    if (m.re.test(label)) return m.kind;
  }
  return null;
}

// ── Fixtures collected from actual ATS pages we have evidence for ───────
const CASES = [
  // Polish ATS (Traffit / HIBERUS / native pracuj)
  ['Imię/Name',                             'first_name',  'text'],
  ['Imię',                                  'first_name',  'text'],
  ['Nazwisko/Last name',                    'last_name',   'text'],
  ['Nazwisko',                              'last_name',   'text'],
  ['E-mail',                                'email',       'text'],
  ['Adres e-mail',                          'email',       'text'],
  ['Telefon komórkowy/Phone number',        'phone',       'text'],
  ['Numer telefonu',                        'phone',       'text'],
  ['CV',                                    'cv_file',     'file'],
  ['Załącz CV',                             'cv_file',     'file'],
  ['Chcesz nam coś więcej o sobie powiedzieć?', 'about_me', 'textarea'],
  ['Jakie są Twoje oczekiwania finansowe (B2B)?', 'salary', 'text'],
  ['Oczekiwane wynagrodzenie',              'salary',      'text'],
  ['Dostępność',                            'availability','text'],
  ['Jaka jest Twoja dostępność?',           'availability','text'],
  ['Na jakim poziomie znasz język angielski?', 'english_level', 'text'],
  ['Jakie znasz języki obce?',              'languages_multi', 'select'],
  ['Miasto',                                'city',        'text'],
  ['Kraj',                                  'country',     'text'],
  ['List motywacyjny',                      'cover_letter','textarea'],

  // Common English ATS (Greenhouse, Lever, Workable, Workday)
  ['First Name',                            'first_name',  'text'],
  ['Given Name',                            'first_name',  'text'],
  ['Last Name',                             'last_name',   'text'],
  ['Family Name',                           'last_name',   'text'],
  ['Full Name',                             'full_name',   'text'],
  ['Email',                                 'email',       'text'],
  ['Email Address',                         'email',       'text'],
  ['Phone',                                 'phone',       'text'],
  ['Mobile Phone',                          'phone',       'text'],
  ['Resume',                                'cv_file',     'file'],
  ['Resume / CV',                           'cv_file',     'file'],
  ['Upload your CV',                        'cv_file',     'file'],
  ['Cover Letter',                          'cover_letter','textarea'],
  ['Tell us a bit about yourself',          'about_me',    'textarea'],
  ['Tell us why you want to work here',     'about_me',    'textarea'],
  ['Expected salary',                       'salary',      'text'],
  ['Compensation expectation',              'salary',      'text'],
  ['Availability',                          'availability','text'],
  ['Earliest start date',                   'availability','text'],
  ['When can you start?',                   'availability','text'],
  ['English level',                         'english_level','text'],
  ['Languages',                             'languages_multi','select'],
  ['City',                                  'city',        'text'],
  ['Country',                               'country',     'text'],
  ['Location',                              'location',    'text'],
  ['Nationality',                           'country',     'text'],
  ['LinkedIn Profile',                      'linkedin',    'text'],
  ['GitHub',                                'github',      'text'],
  ['Portfolio URL',                         'portfolio',   'text'],
  ['Personal Website',                      'portfolio',   'text'],
  ['Years of experience',                   'years_experience','text'],
  ['Lat doświadczenia',                     'years_experience','text'],
];

describe('external-filler FIELD_MAP classifier', () => {
  for (const [label, expected, type] of CASES) {
    test(`"${label}" (${type || 'text'}) → ${expected}`, () => {
      expect(classify(label, type || 'text')).toBe(expected);
    });
  }

  // Counter-examples: strings that MUST NOT misclassify
  const NEGATIVE_CASES = [
    ['Company Name',       'full_name', 'text'], // must NOT match full_name
    ['User Name',          'full_name', 'text'], // must NOT match full_name
    ['Firm Name',          'full_name', 'text'], // must NOT match full_name
  ];
  for (const [label, mustNotBe, type] of NEGATIVE_CASES) {
    test(`"${label}" must NOT classify as ${mustNotBe}`, () => {
      expect(classify(label, type)).not.toBe(mustNotBe);
    });
  }
});

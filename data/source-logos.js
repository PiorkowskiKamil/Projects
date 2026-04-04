// Monochrome SVG logos for job board sources — based on original brand logos
// Gray tones to fit dark theme
const SOURCE_LOGOS = {

  // Pracuj.pl — circle with lowercase "p" and dot
  'pracuj.pl': `<svg viewBox="0 0 100 100" width="16" height="16" xmlns="http://www.w3.org/2000/svg">
    <circle cx="50" cy="50" r="48" fill="#888"/>
    <path d="M33 75V31c0-2 1.5-3.5 3.5-3.5h12c12 0 21 8 21 19s-9 19-21 19H44v9.5H33zm11-22h8c6 0 10-4 10-9.5S58 34 52 34h-8v19z" fill="#111"/>
    <circle cx="72" cy="74" r="5.5" fill="#111"/>
  </svg>`,

  // JustJoin.it — wordmark "justjoin.it" in bold lowercase
  'justjoin.it': `<svg viewBox="0 0 100 32" width="40" height="16" xmlns="http://www.w3.org/2000/svg">
    <text x="2" y="26" font-size="28" font-weight="800" font-family="Arial,Helvetica,sans-serif" fill="#888" letter-spacing="-1">justjoin.it</text>
  </svg>`,

  // No Fluff Jobs — black square with stacked white bold text
  'nofluffjobs': `<svg viewBox="0 0 100 100" width="16" height="16" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="0" width="100" height="100" rx="8" fill="#888"/>
    <text x="8" y="33" font-size="28" font-weight="900" font-family="Arial,Helvetica,sans-serif" fill="#111" letter-spacing="-1">NO</text>
    <text x="8" y="60" font-size="25" font-weight="900" font-family="Arial,Helvetica,sans-serif" fill="#111" letter-spacing="-1">FLUFF</text>
    <text x="8" y="88" font-size="28" font-weight="900" font-family="Arial,Helvetica,sans-serif" fill="#111" letter-spacing="-1">JOBS</text>
  </svg>`,

  // Rocket Jobs — "O" with rocket launching out of it
  'rocketjobs': `<svg viewBox="0 0 100 50" width="32" height="16" xmlns="http://www.w3.org/2000/svg">
    <circle cx="25" cy="30" r="14" fill="none" stroke="#888" stroke-width="6"/>
    <path d="M22 18l-3 8 5-3 5 3-3-8z" fill="#888"/>
    <path d="M24 6l-2 12h4L24 6z" fill="#888"/>
    <path d="M20 14l-4 2 3 4z" fill="#888"/>
    <path d="M28 14l4 2-3 4z" fill="#888"/>
    <text x="44" y="40" font-size="30" font-weight="800" font-family="Arial,Helvetica,sans-serif" fill="#888" letter-spacing="-1">RJ</text>
  </svg>`,

  // LinkedIn — rounded square with "in" letters
  'linkedin': `<svg viewBox="0 0 100 100" width="16" height="16" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="2" width="96" height="96" rx="14" fill="#888"/>
    <rect x="18" y="40" width="12" height="42" fill="#111"/>
    <circle cx="24" cy="26" r="8" fill="#111"/>
    <path d="M44 82V40h12v5c3-4 8-6 14-6 13 0 16 8 16 20v23H74V62c0-7-2-12-8-12-7 0-10 5-10 12v20H44z" fill="#111"/>
  </svg>`,

  // Indeed — arc swoosh over dot over stem with rounded bottom
  'indeed': `<svg viewBox="0 0 100 100" width="16" height="16" xmlns="http://www.w3.org/2000/svg">
    <path d="M25 8c18-4 35 2 48 16" fill="none" stroke="#888" stroke-width="5" stroke-linecap="round"/>
    <circle cx="55" cy="32" r="8" fill="#888"/>
    <path d="M47 48h16v36c0 5-3 10-9 12-4 1-8 0-11-2l5-8c1 1 3 1 4 0 2-1 3-3 3-5V48z" fill="#888"/>
  </svg>`,

  // BulldogJob — bulldog face silhouette
  'bulldogjob': `<svg viewBox="0 0 100 100" width="16" height="16" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="0" width="100" height="100" rx="8" fill="#888"/>
    <text x="50" y="62" font-size="42" font-weight="900" font-family="Arial,Helvetica,sans-serif" fill="#111" text-anchor="middle" letter-spacing="-2">BJ</text>
  </svg>`,

};

function getSourceLogo(source) {
  if (SOURCE_LOGOS[source]) return SOURCE_LOGOS[source];
  // Fallback: first letter in a colored circle
  const letter = (source || '?').charAt(0).toUpperCase();
  return `<svg viewBox="0 0 100 100" width="16" height="16" xmlns="http://www.w3.org/2000/svg">
    <circle cx="50" cy="50" r="48" fill="#636366"/>
    <text x="50" y="66" font-size="50" font-weight="700" font-family="Arial,sans-serif" fill="#1c1c1e" text-anchor="middle">${letter}</text>
  </svg>`;
}

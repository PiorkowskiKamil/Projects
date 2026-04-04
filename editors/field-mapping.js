// Field mapping registry — maps local profile fields to portal-specific capabilities
// Defines which fields each portal supports for push/pull/upload

export const SUPPORTED_FIELDS = {
  linkedin: {
    push: ['title', 'summary', 'skills', 'workHistory', 'education', 'certifications', 'languages'],
    pull: ['title', 'summary', 'skills', 'workHistory', 'education', 'certifications', 'languages'],
    upload: true
  },
  indeed: {
    push: ['summary', 'skills', 'workHistory', 'education'],
    pull: ['title', 'summary', 'skills', 'workHistory', 'education'],
    upload: true
  },
  nofluffjobs: {
    push: ['skills'],
    pull: ['skills'],
    upload: true
  },
  'pracuj.pl': {
    push: [],
    pull: [],
    upload: true
  },
  'justjoin.it': {
    push: [],
    pull: [],
    upload: true
  },
  rocketjobs: {
    push: [],
    pull: [],
    upload: true
  }
  // bulldogjob: no candidate profiles — skipped
};

// Conflict resolution: which portal to trust for each field
export const SOURCE_PRIORITY = {
  title:          ['linkedin', 'indeed', 'nofluffjobs'],
  summary:        ['linkedin', 'indeed'],
  skills:         'union', // merge all unique skills
  workHistory:    ['linkedin', 'indeed'],
  education:      ['linkedin', 'indeed'],
  certifications: ['linkedin'],
  languages:      ['linkedin', 'nofluffjobs'],
  experience:     ['linkedin', 'indeed'],
  projects:       ['linkedin']
};

// All syncable field labels (for UI)
export const FIELD_LABELS = {
  title: 'Title / Headline',
  summary: 'Summary',
  skills: 'Skills',
  workHistory: 'Work History',
  education: 'Education',
  certifications: 'Certifications',
  languages: 'Languages'
};

/**
 * Get the list of pushable/pullable fields for a portal
 */
export function getPortalFields(portal) {
  return SUPPORTED_FIELDS[portal] || { push: [], pull: [], upload: false };
}

/**
 * Get all portals that support a specific operation
 */
export function getPortalsForOperation(operation) {
  return Object.entries(SUPPORTED_FIELDS)
    .filter(([, cap]) => {
      if (operation === 'upload') return cap.upload;
      return cap[operation]?.length > 0;
    })
    .map(([portal]) => portal);
}

/**
 * Resolve conflicts across multiple portal pull results.
 * Returns a merged profile with the best value for each field.
 */
export function resolveConflicts(localProfile, portalResults) {
  const merged = { ...localProfile };
  const conflicts = [];

  // Collect all values per field across portals
  const fieldValues = {};
  for (const { source, profile: portalProfile } of portalResults) {
    if (!portalProfile) continue;
    for (const [field, value] of Object.entries(portalProfile)) {
      if (value === undefined || value === null) continue;
      if (Array.isArray(value) && value.length === 0) continue;
      if (!fieldValues[field]) fieldValues[field] = [];
      fieldValues[field].push({ source, value });
    }
  }

  for (const [field, entries] of Object.entries(fieldValues)) {
    const priority = SOURCE_PRIORITY[field];
    const localValue = localProfile[field];

    if (priority === 'union' && Array.isArray(entries[0]?.value)) {
      // Union merge for array fields (e.g., skills)
      const allValues = new Set([
        ...(Array.isArray(localValue) ? localValue : []),
        ...entries.flatMap(e => e.value)
      ]);
      const newValues = [...allValues].filter(v =>
        !Array.isArray(localValue) || !localValue.includes(v)
      );
      if (newValues.length > 0) {
        merged[field] = [...allValues];
        conflicts.push({
          field,
          type: 'union',
          current: localValue,
          newItems: newValues,
          sources: entries.map(e => e.source)
        });
      }
    } else if (Array.isArray(priority)) {
      // Priority-based for scalar/structured fields
      const bestEntry = priority
        .map(src => entries.find(e => e.source === src))
        .find(e => e);

      if (bestEntry && JSON.stringify(bestEntry.value) !== JSON.stringify(localValue)) {
        merged[field] = bestEntry.value;
        conflicts.push({
          field,
          type: 'priority',
          current: localValue,
          recommended: bestEntry.value,
          recommendedSource: bestEntry.source,
          alternatives: entries.filter(e => e.source !== bestEntry.source)
        });
      }
    }
  }

  return { merged, conflicts };
}

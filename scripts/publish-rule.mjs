// The one rule for whether the image of a source may be in the repository and on the site.
const OPEN_LICENSES = [
  'CC0-1.0',
  'public-domain',
  'CC-BY-3.0',
  'CC-BY-4.0',
  'CC-BY-SA-2.5',
  'CC-BY-SA-3.0',
  'CC-BY-SA-3.0-NL',
  'CC-BY-SA-4.0',
  'attribution',
];

export function mayPublishImage({ license, permission }) {
  return OPEN_LICENSES.includes(license) || (license === 'permission' && Boolean(permission?.from && permission?.date));
}

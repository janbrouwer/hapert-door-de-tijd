// When the picture of a source may be copied into the repository, and from which publishers the site may load one.
const OPEN_LICENSES = [
  'CC0-1.0',
  'public-domain',
  'CC-BY-3.0',
  'CC-BY-4.0',
  'CC-BY-SA-2.5',
  'CC-BY-SA-3.0',
  'CC-BY-SA-3.0-NL',
  'CC-BY-SA-4.0',
  'CC-BY-ND-4.0', // a copy stays unchanged apart from size: no crop is written to a file
  'attribution',
];

// Publishers whose pictures the site may load, never copy: permanent address, status 200 from another site, no change with a foreign Referer.
// Each entry is the start of an address after https://: a shared server serves more publishers than the ones checked.
export const REMOTE_IMAGE_STARTS = [
  'upload.wikimedia.org/wikipedia/commons/', // Wikimedia Commons, checked 2027-01-01
  'thumb.wikimedia.org/wikipedia/commons/', // Wikimedia Commons thumbnails, checked 2027-01-01
  'images.memorix.nl/brd/', // Stadsarchief Breda, checked 2027-01-01
  'images.memorix.nl/rce/', // Rijksdienst voor het Cultureel Erfgoed, checked 2027-01-01
];

export function mayPublishImage({ license, permission }) {
  return OPEN_LICENSES.includes(license) || (license === 'permission' && Boolean(permission?.from && permission?.date));
}

// Guards what goes into public/ (images, files, links) and makes the sources as the viewer reads them.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { checkThumbnails, hasPicture, resolveId } from '../../src/places/links.js';
import { holdsGpsPosition } from '../gps-position.mjs';
import { error, errors } from './checks.mjs';
import { LICENSES } from './licenses.mjs';

const IN_PUBLIC = ['data.json', 'images', 'landscape', 'subsurface', 'fonts', 'graph.json', 'llms.txt', 'wiki'];
const ALLOWED_IN_PUBLIC =
  /^public\/(data\.json|images\/.+|fonts\/.+\.(woff2|txt)|landscape\/((meta|buildings|parcels|addresses|demolished)\.json|trees\/(all|\d+_\d+)\.json|smooth\.bin|\d+\/\d+\/\d+\.(webp|json|height))|subsurface\/(meta\.json|(columns|layers)\.bin)|graph\.json|llms\.txt|wiki\/(index\.html|wiki\.css|bronnen\/index\.html|(plekken|bronnen|verhalen)\/[a-z0-9-]+\/index\.html))$/;

/** Every public image file and thumbnail must belong to a source, and hold no GPS position. */
export function checkImages(sources) {
  const known = new Set(Object.values(sources).flatMap((b) => [b.image ?? []].flat()));
  const names = (folder) => (existsSync(folder) ? readdirSync(folder).filter((f) => !f.startsWith('.')) : []);
  // only in images/ is "thumbnails" expected: one inside thumbnails/ is a stray like any other
  const images = names('public/images').filter((f) => f !== 'thumbnails');
  for (const f of images) if (!known.has(f)) error(`public/images/${f}`, 'belongs to no source');
  // pipeline/thumbnails.py puts the hash of the image in the thumbnail
  const isCurrent = (f) =>
    readFileSync(`public/images/thumbnails/${f}`).includes(
      createHash('sha1')
        .update(readFileSync(`public/images/${f}`))
        .digest('hex'),
    );
  const thumbnails = names('public/images/thumbnails');
  for (const [f, text] of checkThumbnails(images, thumbnails, isCurrent)) error(`public/images/thumbnails/${f}`, text);
  for (const [folder, files] of [
    ['public/images', images],
    ['public/images/thumbnails', thumbnails],
  ]) {
    for (const f of files) {
      if (
        statSync(`${folder}/${f}`, { throwIfNoEntry: false })?.isFile() &&
        holdsGpsPosition(readFileSync(`${folder}/${f}`))
      )
        errors.push(`"${folder}/${f}" holds a GPS position: remove the metadata`);
    }
  }
}

/** The viewer and the wiki send a reader of a photo without image to its source, so a photo with a card needs a link. */
export function checkPhotoLinks(sources) {
  for (const [id, source] of Object.entries(sources)) {
    if (source.kind === 'photo' && !source.image && !source.url && (source.shows?.length || source.viewpoint))
      error(
        `data/sources/${id}.yaml`,
        `source "${id}" is a photo with no image and no link: add "url" with the page where it can be seen`,
      );
  }
}

/** Everything in public/ ends up on the site. */
export function checkPublic(folder = 'public') {
  if (!existsSync(folder)) return;
  for (const d of readdirSync(folder, { withFileTypes: true })) {
    const f = `${folder}/${d.name}`;
    if (d.isSymbolicLink()) error(f, 'a symlink is not allowed in public/');
    else if (d.name === '.DS_Store' && d.isFile()) continue;
    else if (d.name.startsWith('.')) error(f, 'a hidden file is not allowed in public/');
    else if (folder === 'public' && !IN_PUBLIC.includes(d.name))
      error(f, `does not belong here, public/ only holds: ${IN_PUBLIC.join(', ')}`);
    else if (d.isDirectory()) checkPublic(f);
    else if (!ALLOWED_IN_PUBLIC.test(f))
      error(f, 'does not belong here, an image belongs in public/images/, with a source');
  }
}

export function refuseSymlinks(path) {
  const kind = lstatSync(path, { throwIfNoEntry: false });
  if (kind?.isSymbolicLink()) error(path, 'a symlink is not allowed in data/');
  else if (kind?.isDirectory()) for (const f of readdirSync(path)) refuseSymlinks(join(path, f));
}

/** The sources as the viewer reads them: rights in words and `shows.what` as a place where possible. */
export function forViewer(sources, places) {
  return Object.fromEntries(
    Object.entries(sources).map(([id, b]) => {
      const sharedUrl =
        b.kind === 'photo' &&
        !hasPicture(b) &&
        b.url &&
        Object.entries(sources).some(([other, { url }]) => other !== id && url === b.url); // a general page then, not the photo
      return [
        id,
        {
          ...b,
          sharedUrl: sharedUrl || undefined,
          permission: undefined,
          rights: LICENSES[b.license]?.text,
          licenseUrl: LICENSES[b.license]?.url,
          shows: b.shows?.map((t) => (t.what ? { ...t, what: resolveId(t.what, places) } : t)),
        },
      ];
    }),
  );
}

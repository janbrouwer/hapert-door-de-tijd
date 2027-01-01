// Checks that the soil layers and the landscape files agree with the sources in data/.
import { existsSync, readFileSync } from 'node:fs';
import { checkFields, checkSource, error } from './checks.mjs';

const LAYER_FIELDS = ['code', 'name', 'text', 'officialName', 'age', 'years', 'from', 'rationale', 'source', 'page'];

/** Every layer that occurs in the area must be in the table: otherwise it silently stays in every year. */
export function checkSubsurface(layers, sources) {
  const f = 'data/subsurface.yaml';
  for (const r of layers) {
    checkFields(r, LAYER_FIELDS, '', f);
    if (
      !r.code ||
      !r.name ||
      !r.officialName ||
      !r.age ||
      !r.text ||
      (r.from !== undefined && typeof r.from !== 'number')
    )
      error(f, `${r.code} needs code, name, officialName, age and text, and from is a year`);
    checkSource(r.source, sources, f, `layer "${r.code}": `);
  }
  const meta = 'public/subsurface/meta.json';
  if (existsSync(meta))
    for (const { code } of JSON.parse(readFileSync(meta, 'utf8')).units)
      if (!layers.some((r) => r.code === code)) error(f, `layer "${code}" from ${meta} is missing`);
  return layers;
}

/** The landscape must say from which sources it was made, otherwise the credit is not right. */
export function checkLandscape(sources) {
  const f = 'public/landscape/meta.json';
  if (!existsSync(f)) return;
  const meta = JSON.parse(readFileSync(f, 'utf8'));
  for (const field of ['size', 'maxLevel', 'baseHeight', 'sources'])
    if (meta[field] === undefined) error(f, `"${field}" is missing`);
  if (!meta.demo && !meta.sources?.length) error(f, 'name in "sources" which sources the landscape was made from');
  if (meta.sources?.length) checkSource(meta.sources, sources, f);
}

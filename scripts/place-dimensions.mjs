// Puts each number of shape.dimensions where the model reads it, for the data build and the model tests; checking them is up to data.mjs.
export const isBlock = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** `onTaken` gets the name of a dimension whose key already holds something; that one is not placed. */
export function placeDimensions(shape, onTaken = () => {}) {
  if (!isBlock(shape?.dimensions)) return shape;
  const result = structuredClone(shape);
  for (const [name, dimension] of Object.entries(shape.dimensions)) {
    if (!isBlock(dimension)) continue;
    const path = name.split('.');
    const key = path.pop();
    let block = path.length && isBlock(result.parts) && Object.hasOwn(result.parts, path[0]) ? result.parts : result;
    for (const step of path) block = isBlock(block) ? (block[step] ??= {}) : undefined;
    if (!isBlock(block) || Object.hasOwn(block, key)) onTaken(name);
    else block[key] = dimension.number;
  }
  return result;
}

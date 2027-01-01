// Loads the data and the landscape once, and puts our own research over the buildings. Everything else imports the result from here.
import { jumpYear } from '../places/links.js';
import { splitExtension } from '../landscape/extension.js';
import { demoLandscape, gableRoof } from '../landscape/demo.js';
import { realLandscape } from '../landscape/real.js';
import { MODELS } from '../landscape/models.js';
import { withRegister } from '../landscape/register.js';
import { loadSubsurface } from '../landscape/subsurface.js';
import { loadSmooth } from '../landscape/smooth.js';
import { cellExists, inside, bounds } from '../landscape/boundary.js';
import { applySubsurface, applySmooth } from '../view/subsurface.js';

export const data = await (await fetch('./data.json')).json();
export const landscape = (await realLandscape()) ?? demoLandscape();
export const { area, sources, places, stories } = data;
export const cadastreYear = area.cadastreYear;

// Own research goes above the map data: tie places to buildings, or put them down ourselves
export const buildings = landscape.buildings;
export const exists = cellExists(landscape.meta);
// For the ground level under our own buildings: first collect all spots, then fetch the cells in one go
const onTerrain = []; // [point, set(height)], in the order they were put down
for (const o of places) {
  const range = (d, open) => (d ? [d.earliest ?? -Infinity, d.latest ?? Infinity] : open);
  let building = o.bag && buildings.find((p) => p.id === o.bag);
  if (building) building.mapData ??= { ...building }; // the BAG itself, before own research goes over it
  const v = o.shape;
  const build = (x, y) =>
    v.model
      ? MODELS[v.model](x, y, v, o.location?.rd)
      : {
          faces: gableRoof(
            x,
            y,
            v.length ?? 22,
            v.width ?? 8.5,
            v.eaves ?? 2.5,
            v.ridge ?? 7.5,
            ((v.rotation ?? 0) * Math.PI) / 180,
          ),
        };
  if (building && v?.model) {
    // our model in the spot of the building from the BAG, or on shape.anchor
    const model = build(...(v.anchor?.map((w, i) => w - landscape.meta.origin[i]) ?? [building.x, building.y]));
    Object.assign(
      building,
      v.register ? withRegister(model, building.faces, v.register, landscape.meta.origin) : model,
      { ownColor: v.ownColor },
    );
  }
  if (!building && (v?.model || (o.kind === 'building' && v)) && o.location?.rd && landscape.meta.origin) {
    const [x, y] = o.location.rd.map((v, i) => v - landscape.meta.origin[i]);
    if (x < 0 || y < 0 || x >= landscape.meta.size || y >= landscape.meta.size) continue;
    const n = landscape.meta.minLevel ?? 0;
    const cellSize = 100 * 2 ** n;
    const [i, j] = [Math.floor(x / cellSize), Math.floor(y / cellSize)];
    if ((landscape.meta.boundary && !inside(landscape.meta.boundary, x, y)) || !exists(n, i, j)) continue;
    building = {
      id: o.id,
      x,
      y,
      style: v.style ?? 'thatch',
      from: cadastreYear,
      to: Infinity,
      fromRange: [-Infinity, Infinity],
      certainty: 1,
      isBuilding: o.kind === 'building',
      ownColor: v.ownColor,
      ...build(x, y),
    };
    buildings.push(building);
    const placed = building;
    onTerrain.push([
      [x, y],
      (groundLevel) => {
        placed.groundLevel = groundLevel;
      },
    ]);
    // A vehicle stands on two points of the track: the height of the terrain there too
    for (const axle of new Set(building.axles))
      for (const [point, field] of [
        [axle.a, 'heightA'],
        [axle.b, 'heightB'],
      ])
        onTerrain.push([
          point,
          (groundLevel) => {
            axle[field] = groundLevel ?? placed.groundLevel;
          },
        ]);
  }
  if (!building) continue;
  if (o.extension)
    Object.assign(
      building,
      splitExtension(
        building.faces,
        o.extension.line.map((p) => p.map((w, i) => w - landscape.meta.origin[i])),
        o.extension.from,
      ),
    );
  if (o.bag && o.location?.rd) [building.x, building.y] = o.location.rd.map((w, i) => w - landscape.meta.origin[i]); // the label on the oldest part, not in the middle of the building of now
  Object.assign(building, { name: o.name, place: o });
  if (o.start) {
    building.fromRange = range(o.start);
    building.from = Number.isFinite(building.fromRange[1]) ? building.fromRange[1] : building.fromRange[0];
    building.certainty = o.start.certainty;
  }
  if (o.end) {
    building.toRange = range(o.end);
    building.to = jumpYear('end', building.toRange);
  }
}
{
  const n = landscape.meta.minLevel ?? 0;
  const cellOf = ([x, y]) => [Math.floor(x / (100 * 2 ** n)), Math.floor(y / (100 * 2 ** n))];
  const needed = new Map(
    onTerrain
      .map(([point]) => cellOf(point))
      .filter(([i, j]) => exists(n, i, j))
      .map((v) => [String(v), v]),
  );
  await Promise.all([...needed.values()].map(([i, j]) => landscape.loadCell(n, i, j)));
  // A cell that does not exist would otherwise silently give the base height
  for (const [point, set] of onTerrain) set(exists(n, ...cellOf(point)) ? landscape.heightAt(...point, n) : undefined);
}
buildings.forEach((p, i) => {
  p.number = i;
});
// A gate post is on the map but does not count as a building
export const countedBuildings = buildings.filter((p) => p.isBuilding !== false);

// After putting down the buildings: from here on heightAt follows the chosen year
export const geotop = landscape.meta.demo ? null : await loadSubsurface(landscape.meta.origin);
export const subsurface = geotop && applySubsurface(geotop, landscape, data.subsurface);
const inUse = [...(landscape.meta.sources ?? []), ...(subsurface ? ['geotop'] : [])];
export const datasets = Object.entries(sources).filter(([id]) => inUse.includes(id));
const smoothGround = await loadSmooth(landscape.meta.smooth);
export const smooth = smoothGround && applySmooth(smoothGround, landscape, subsurface);

export const { size: areaSize, minLevel = 0, maxLevel, demo } = landscape.meta;
export const [left, bottom, right, top] = landscape.meta.boundary
  ? bounds(landscape.meta.boundary)
  : [0, 0, areaSize, areaSize]; // you can pan within this

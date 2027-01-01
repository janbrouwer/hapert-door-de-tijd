// Loads the data and the landscape once, and puts our own research over the buildings. Everything else imports the result from here.
import { demoLandscape } from '../landscape/demo.js';
import { realLandscape } from '../landscape/real.js';
import { loadSubsurface } from '../landscape/subsurface.js';
import { loadSmooth } from '../landscape/smooth.js';
import { cellExists, bounds } from '../landscape/boundary.js';
import { applySubsurface, applySmooth } from '../view/subsurface.js';

export const data = await (await fetch('./data.json')).json();
export const landscape = (await realLandscape()) ?? demoLandscape();
export const { area, sources, places, stories } = data;
export const cadastreYear = area.cadastreYear;

export const buildings = landscape.buildings;
export const exists = cellExists(landscape.meta);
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

// Makes the one 3D view of the landscape, with the track of the tram in it.
import { sharedUniforms } from './material.js';
import { TileView } from './tiles.js';
import { $ } from '../app/page.js';
import { landscape } from '../app/load.js';

sharedUniforms.uBaseHeight.value = landscape.meta.baseHeight;

export const tileView = new TileView($('landscape'), landscape);

// All general cards, and which of them are in the row now.
import { positionOfYear } from '../app/time.js';
import { cards } from './general-row.js';
import { NOW } from '../app/page.js';
import { data, cadastreYear } from '../app/load.js';
import { s } from '../app/state.js';

export const general = cards(data);
export const timeline = general.filter((k) => !k.mapOnly); // the row when you follow nothing
export const currentRow = () => s.follow?.visible ?? timeline;
export const onSlider = (year) => positionOfYear(year, NOW, cadastreYear);

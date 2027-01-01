// All general cards, and which of them are in the row now.
import { positionOfYear } from '../app/time.js';
import { NOW } from '../app/page.js';
import { cadastreYear } from '../app/load.js';

export const onSlider = (year) => positionOfYear(year, NOW, cadastreYear);

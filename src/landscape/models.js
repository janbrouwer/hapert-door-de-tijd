// The models by the name that `shape.model` in data/ gives them. The viewer builds with them, the data check tries them.
import { factory } from './factory.js';
import { mansion } from './mansion.js';
import { church } from './church.js';
import { churchTower } from './church-tower.js';
import { mill } from './mill.js';
import { flatRoof } from './flat-roof.js';
import { gatePosts } from './gate-posts.js';
import { severinusChurch } from './severinus-church.js';
import { wings } from './wings.js';
import { tram } from './tram.js';

export const MODELS = {
  factory,
  mansion,
  church,
  'church-tower': churchTower,
  mill,
  'flat-roof': flatRoof,
  'gate-posts': gatePosts,
  'severinus-church': severinusChurch,
  tram,
  wings,
};

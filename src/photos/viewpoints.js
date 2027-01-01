// The dots on the map: where the photographer of a photo stood, with a short cone in the viewing direction.
import { groupDots, fan } from './photo-pose.js';
import { texts } from '../texts.js';

const HIT = 16; // half the dot with its white edge, in pixels
const CAMERA =
  'M-6-3.2h2.600l1.300-1.900h4.200l1.300 1.900h2.600v7.400h-12zM-1.900.5a1.900 1.900 0 1 0 3.8 0a1.900 1.900 0 1 0-3.8 0';
const svg = (tag) => document.createElementNS('http://www.w3.org/2000/svg', tag);
/** A small icon of one path, only to look at: the button around it has the name. */
export function icon(path, viewBox = '0 0 20 20') {
  const [drawing, line] = [svg('svg'), svg('path')];
  drawing.setAttribute('viewBox', viewBox);
  drawing.setAttribute('aria-hidden', 'true');
  line.setAttribute('d', path);
  drawing.append(line);
  return drawing;
}
/** The white camera of a dot. */
export const cameraIcon = () => icon(CAMERA, '-6 -6 12 12');
const octagon = (x, y, r) =>
  Array.from({ length: 8 }, (_, i) => [
    x + r * 1.083 * Math.cos((i * Math.PI) / 4 + Math.PI / 8),
    y + r * 1.083 * Math.sin((i * Math.PI) / 4 + Math.PI / 8),
  ]);

/** layer: a box over the whole screen that catches no clicks itself. select(dot): a dot is tapped. group(dot, dots): a dot with a number. */
export function makeViewpoints(layer, { select, group }) {
  const cones = svg('svg');
  cones.setAttribute('class', 'cones');
  cones.setAttribute('aria-hidden', 'true');
  layer.prepend(cones); // below the names
  let dots = [];

  return {
    /** next: [{ id, title, point: { x, y, groundLevel }, bearing, active }]. active: the photo of the open card. */
    set(next) {
      for (const s of dots) {
        s.button.remove();
        s.cone.remove();
      }
      dots = next.map((item) => {
        const mark = document.createElement('span');
        const button = Object.assign(document.createElement('button'), {
          type: 'button',
          className: `dot${item.active ? ' active' : ''}`,
          hidden: true,
        });
        button.append(mark);
        const cone = svg('path');
        cones.append(cone);
        const dot = { ...item, button, mark, cone, group: [] };
        button.onclick = () => (dot.group.length > 1 ? group(dot, dot.group) : select(dot));
        layer.append(button);
        return dot;
      });
    },
    /** Every frame, like the labels. Returns the polygons of dots and cones, which the names stay clear of. */
    draw(screenPosition, viewWidth, viewHeight, covered) {
      const inView = dots.filter((s) => {
        [s.ownX, s.ownY] = screenPosition(s.point);
        s.group = [];
        return s.ownX >= 0 && s.ownX <= viewWidth && s.ownY >= 0 && s.ownY <= viewHeight;
      });
      for (const { x, y, members } of groupDots(inView.map((s) => [s.ownX, s.ownY])))
        Object.assign(inView[members[0]], { x, y, group: members.map((i) => inView[i]) });
      const polygons = [];
      for (const s of dots) {
        const count = s.group.length;
        const free =
          count &&
          !covered.some((v) => s.x + HIT > v.left && s.x - HIT < v.right && s.y + HIT > v.top && s.y - HIT < v.bottom);
        if (s.button.hidden === !!free) s.button.hidden = !free;
        let path = '';
        if (free) {
          if (s.count !== count) {
            s.count = count;
            if (count > 1) {
              s.mark.textContent = count;
              s.button.setAttribute('aria-label', texts.photosTogether(count));
            } else {
              s.mark.replaceChildren(cameraIcon());
              s.button.setAttribute('aria-label', texts.photographerStoodHere(s.title));
            }
          }
          const where = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`;
          if (s.where !== where) s.button.style.transform = s.where = where;
          polygons.push(octagon(s.x, s.y, s.active ? HIT + 2 : HIT));
          if (count === 1 && !s.active) {
            const { x, y, groundLevel } = s.point;
            const meter = (dx, dy) => {
              const [px, py] = screenPosition({ x: x + dx, y: y + dy, groundLevel });
              return [(px - s.x) / 100, (py - s.y) / 100];
            };
            const points = fan(meter(100, 0), meter(0, 100), s.bearing).map(([px, py]) => [s.x + px, s.y + py]);
            path = `M${points.map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join('L')}Z`;
            polygons.push(points);
          }
        }
        if (s.path !== path) s.cone.setAttribute('d', (s.path = path));
      }
      return polygons;
    },
  };
}

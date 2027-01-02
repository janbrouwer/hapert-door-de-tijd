// The pins above the map, one per place with a story.

import { liftClear } from '../photos/photo-pose.js';
import { inside } from '../landscape/boundary.js';
import { normal } from '../landscape/normal.js';
import { texts } from '../texts.js';
import { ICONS, PLACE_ICON } from './icons.js';

const NEAR = 60; // pixels: closer than this they become one pin with a number
// The sizes of main.css, so nothing has to be measured. LETTER: the width per character at 15 pixels, a bit more than the widest name there is now
const LETTER = 8.6;
const textWidth = (text, size = 15) =>
  (Math.max(...text.split('\n').map((line) => line.length)) * LETTER * size) / 15 + 4;
const lineCount = (text) => text.split('\n').length;
const overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
/** Stacks pins that touch: `bottomY` becomes the point on the screen the pin points to. d: the diameter of the circle. From bottom to top, so they do not jump while turning. */
export function stack(pins) {
  const placed = [];
  const heightOf = (m) => Math.max(44, m.d + 10); // circle, tip and some air, and never smaller than a finger needs
  for (const m of [...pins].sort((a, b) => b.y - a.y || a.muted - b.muted)) {
    let below;
    m.bottomY = m.y;
    const touches = (g) =>
      Math.abs(g.x - m.x) < (g.d + m.d) / 2 + 4 &&
      m.bottomY - heightOf(m) < g.bottomY &&
      g.bottomY - heightOf(g) < m.bottomY;
    while ((below = placed.find(touches))) m.bottomY = below.bottomY - heightOf(below);
    placed.push(m);
  }
}
/** The distance seen from above from [x, y] to segment ab, and the height of the edge at that point. */
function edgeAt([ax, ay, az], [bx, by, bz], x, y) {
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return [Math.hypot(ax + t * dx - x, ay + t * dy - y), az + t * (bz - az)];
}
/**
 * Gives per year how many meters above the ground the label of a building points: the highest roof face above the point of the building.
 * With nothing there in that year, the edge of a roof face that is closest to the point seen from above.
 * With only walls, the highest point.
 */
export function labelHeight({ x, y, faces = [], years }) {
  const parts = faces.map(([, ...rings], i) => {
    const n = normal(rings[0], x, y);
    const [px, py, pz] = rings[0][0];
    const flat = Math.abs(n[2]) > 1e-6 * Math.hypot(...n); // not upright
    const above =
      flat && inside([rings.map((ring) => [...ring, ring[0]])], x, y)
        ? pz - (n[0] * (x - px) + n[1] * (y - py)) / n[2]
        : null;
    const edges = flat ? rings.flatMap((ring) => ring.map((a, k) => edgeAt(a, ring[(k + 1) % ring.length], x, y))) : [];
    const [edge] = edges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    return {
      from: years?.[i]?.from ?? -Infinity,
      to: years?.[i]?.to ?? Infinity,
      top: Math.max(...rings.flat().map((p) => p[2])),
      above,
      edge,
    };
  });
  const compute = (year) => {
    const standing = parts.filter((d) => d.from <= year && year <= d.to);
    const above = standing.flatMap((d) => d.above ?? []);
    if (above.length) return Math.max(0, ...above);
    const [edge] = standing.flatMap((d) => (d.edge ? [d.edge] : [])).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    return Math.max(0, ...(edge ? [edge[1]] : standing.map((d) => d.top)));
  };
  // Asked again every frame, mostly for the same year
  let previous;
  let height;
  return (year) => {
    if (year !== previous) [previous, height] = [year, compute(year)];
    return height;
  };
}
const make = (tag, properties) => Object.assign(document.createElement(tag), properties);

/** layer: a box over the whole screen that catches no mouse itself. select(place): a pin or a name from the list is tapped. */
export function makeLabels(layer, { select }) {
  const menu = make('div', { className: 'label-menu glass', hidden: true });
  menu.setAttribute('role', 'group');
  layer.append(menu);
  let labels = [];
  let menuAnchor = null;

  /** focus: if the list had the focus, give it back to the label. */
  const close = ({ focus = false } = {}) => {
    const was = !menu.hidden;
    const back = focus && menu.contains(document.activeElement) ? menuAnchor.label.button : null;
    menu.hidden = true;
    menuAnchor = null;
    back?.focus();
    return was;
  };
  /** anchor: { button, x, y } the list belongs to, x and y move with the map. lines: [{ name, count?, label, select() }]. */
  const openMenu = (anchor, name, lines) => {
    menu.setAttribute('aria-label', name);
    menu.replaceChildren(
      ...lines.map((line) => {
        const button = make('button', {
          type: 'button',
          onclick: () => {
            close();
            line.select();
          },
        });
        button.append(line.name, ...(line.count ? [make('span', { textContent: line.count })] : []));
        button.setAttribute('aria-label', line.label);
        return button;
      }),
    );
    menu.hidden = false;
    menuAnchor = { label: anchor, x: anchor.x, y: anchor.y };
    const { offsetWidth: w, offsetHeight: h } = menu;
    menu.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, anchor.x - w / 2))}px`;
    menu.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, anchor.y - 8))}px`;
    menu.firstElementChild.focus();
  };
  /** The photo in the circle. If it does not load, the drawing stays. */
  const showPhoto = (m, photo) => {
    m.photo = photo;
    m.button.classList.toggle('with-photo', !!photo);
    m.disc.style.backgroundImage = photo ? `url("${photo}")` : '';
    if (!photo) return;
    const owner = m.group.find((g) => g.place.photo === photo);
    Object.assign(new Image(), {
      referrerPolicy: photo.startsWith('https://') ? 'no-referrer' : '',
      onerror: () => {
        owner.broken = true;
      },
      src: photo,
    });
  };
  const placeLines = (label) =>
    label.group.map(({ place, name }) => ({
      name,
      count: place.count,
      label: texts.placeWithCount(name.replace('\n', ', '), place.count),
      select: () => select(place),
    }));
  addEventListener('pointerdown', (e) => {
    if (!menu.contains(e.target) && !e.target.closest?.('.label')) close();
  });

  return {
    close,
    openList: openMenu,
    /** places: [{ id, name, count, point: { x, y, groundLevel }, height(), whenText(), active, photo, icon }]. height: meters above the ground where the pin points. whenText: when the place existed, or empty when it exists in the selected year. active: this place is selected. photo: address of a small photo, otherwise the drawing `icon` of icons.js stands in the pin. */
    set(places) {
      close();
      for (const m of labels) m.button.remove();
      labels = places.map((place) => {
        const disc = make('i', {
          innerHTML: `<svg viewBox="0 0 20 20" aria-hidden="true">${ICONS[place.icon] ?? PLACE_ICON}</svg>`,
        });
        const box = make('span', { hidden: true });
        const counter = make('b', { hidden: true });
        const button = make('button', {
          type: 'button',
          className: `label${place.active ? ' active' : ''}`,
          hidden: true,
        });
        button.append(disc, box, counter);
        const label = { place, button, disc, box, counter, group: [] };
        button.onclick = () =>
          label.group.length > 1 ? openMenu(label, texts.placesWithStories, placeLines(label)) : select(place);
        layer.insertBefore(button, menu);
        return label;
      });
    },
    /** Every frame. screenPosition(point) gives pixels; covered are the boxes of the controls, keepFree the polygons a pin stays above. tight: the selected pin rather disappears than touches something. closest: zooming in further is impossible, so groups fall apart and the pins stack. Reads nothing from the layout. */
    draw(screenPosition, viewWidth, viewHeight, covered, keepFree, tight = false, closest = false) {
      const groups = [];
      for (const m of labels) {
        const whenText = m.place.whenText();
        m.muted = !!whenText;
        m.name = whenText ? `${m.place.name}\n${whenText}` : m.place.name;
      }
      // Places that exist in this year go first. A group is only gray when none of its places exists now. The buttons themselves do not swap, so the tab order stays the same
      for (const m of [...labels].sort((a, b) => a.muted - b.muted)) {
        [m.x, m.y] = screenPosition(m.place.point, m.place.height());
        m.bottomY = m.y;
        m.group = [];
        if (m.x < 0 || m.x > viewWidth || m.y < 0 || m.y > viewHeight) continue;
        const near = !closest && groups.find((g) => Math.hypot(g.x - m.x, g.y - m.y) < NEAR);
        if (near) near.group.push(m);
        else {
          m.group = [m];
          groups.push(m);
        }
      }
      // The photo of the pin: in a group that of the first place with a photo. Only a new photo changes the layout
      for (const m of groups) {
        const photo = m.group.find((g) => g.place.photo && !g.broken)?.place.photo ?? null;
        if (m.photo !== photo) showPhoto(m, photo);
        m.small = m.photo ? 44 : 32;
        m.d = m.place.active ? (m.photo ? 96 : 60) : m.small; // as in main.css
      }
      if (closest) stack(groups);
      const taken = []; // where a pin already is, for lifting
      const pins = [];
      const names = [];
      // The selected place first, then from bottom to top: when a pin moves up, the pin above it moves too
      for (const m of [...labels].sort((a, b) => b.place.active - a.place.active || b.bottomY - a.bottomY)) {
        const together = m.group.length > 1;
        // Where the pin comes, or null when there is no room for it. text: the name that belongs below the selected pin
        const fit = ([text, d], touch) => {
          if (touch && tight && m.place.active) return null;
          const lift = text ? lineCount(text) * 20 + 13 : 8; // the name stands between the pin and the point
          const half = Math.max(d / 2, text ? textWidth(text, 17) / 2 : 0);
          const box = {
            left: m.x - half,
            right: m.x + (together ? d / 2 + 8 : half),
            top: m.bottomY - lift - d - (together ? 5 : 0),
            bottom: m.bottomY - (text ? 4 : 1),
          };
          if (text && (box.left < 0 || box.right > viewWidth)) return null;
          const hidden = (up) =>
            box.top - up < (up > 0 ? 0 : -d / 2) /* half out of view: then only the tip is left to see */ ||
            covered.some(
              (v) => box.right > v.left && box.left < v.right && m.bottomY > v.top && box.top - up < v.bottom,
            );
          // A pin moves up on a longer stem, the selected place as far as needed. If that fails, rather touch a dot than lose the pin. It never goes over another pin
          const clear = touch ? 0 : liftClear(box, keepFree, m.place.active ? Infinity : 45);
          const up = clear + liftClear({ ...box, top: box.top - clear, bottom: box.bottom - clear }, taken);
          return hidden(up) ? null : { up, lift, text, d, box };
        };
        // With no room below the selected pin for the name with years, only the name, otherwise none. If even then it does not fit, the pin gets as small as the others
        const captions = m.place.active && !together ? [m.name, m.place.name, ''] : [''];
        const choices = !m.group.length
          ? []
          : [...captions.map((t) => [t, m.d]), ...(m.place.active ? [['', m.small]] : [])];
        let here = null;
        // First try everything lifted, only then at the normal height over a dot
        for (const touch of [false, true]) for (const choice of choices) here ??= fit(choice, touch);
        if (m.button.hidden === !!here) m.button.hidden = !here;
        if (!here) continue;
        const { up, lift, box } = here;
        m.d = here.d;
        m.button.classList.toggle('compact', m.place.active && m.d === m.small);
        m.button.classList.toggle('group', together);
        m.button.classList.toggle('muted', m.muted);
        const label = together ? texts.showPlaceList(m.group.length) : texts.showPlace(m.name.replace('\n', ', '));
        if (m.label !== label) m.button.setAttribute('aria-label', (m.label = label));
        if (m.counter.hidden === together) m.counter.hidden = !together;
        if (together && m.counter.textContent !== `${m.group.length}`) m.counter.textContent = `${m.group.length}`;
        const bottomY = m.bottomY - up;
        // lifting keeps 8 pixels free, and pins may just touch
        taken.push([
          [box.left + 8, box.top - up + 8],
          [box.right - 8, box.top - up + 8],
          [box.right - 8, box.bottom - up - 8],
          [box.left + 8, box.bottom - up - 8],
        ]);
        pins.push({
          m,
          bottomY,
          text: here.text,
          left: box.left,
          right: box.right,
          top: box.top - up,
          bottom: box.bottom - up,
        });
        const where = `translate(${m.x.toFixed(1)}px, ${bottomY.toFixed(1)}px) translate(-50%, calc(-100% - ${lift}px))`;
        if (m.where !== where) m.button.style.transform = m.where = where;
        // From the tip of the pin, or from below the name, to the point on the map. point: how far that lies below the button
        const point = (m.y - bottomY + lift).toFixed(1);
        const post = (m.y > bottomY ? m.y - bottomY + (here.text ? 4 : lift - 7) : 0).toFixed(1);
        if (m.post !== `${point} ${post}`) {
          m.post = `${point} ${post}`;
          m.button.style.setProperty('--point', `${point}px`);
          m.button.style.setProperty('--post', `${post}px`);
        }
        const depth = Math.round(bottomY - viewHeight); // lower on the screen lies in front, so a post passes behind the pin below it
        if (m.depth !== depth) m.button.style.zIndex = m.depth = depth;
      }
      // Then the names beside the pins, from top to bottom, so that the lowest gives way
      for (const pin of pins.sort((a, b) => a.bottomY - b.bottomY)) {
        const { m, bottomY } = pin;
        let text = pin.text;
        let side = null;
        if (!m.place.active && m.group.length === 1) {
          const fits = (t, where) => {
            const width = textWidth(t);
            const height = lineCount(t) * 17;
            const off = m.d / 2 + 6;
            const middle = bottomY - 8 - m.d / 2;
            const box = {
              left: where === 'right' ? m.x + off : m.x - off - width,
              top: middle - height / 2,
              bottom: middle + height / 2,
            };
            box.right = box.left + width;
            if (box.left < 0 || box.right > viewWidth || box.top < 0 || box.bottom > viewHeight) return null;
            if (
              covered.some((v) => overlap(box, v)) ||
              names.some((v) => overlap(box, v)) ||
              pins.some((v) => v !== pin && overlap(box, v))
            )
              return null;
            return liftClear(box, keepFree) ? null : box; // below a dot a name cannot be read
          };
          const variants = [...new Set([m.name, m.place.name])];
          const sides = ['right', 'left'];
          // A name keeps its side as long as it fits, otherwise it jumps to and fro while the map moves
          const choices = m.side
            ? [m.side, ...sides.filter((k) => k !== m.side)].flatMap((k) => variants.map((t) => [t, k]))
            : variants.flatMap((t) => sides.map((k) => [t, k]));
          let box = null;
          for (const [t, k] of choices) if (!box && (box = fits(t, k))) [text, side] = [t, k];
          if (box) names.push(box);
          m.side = side ?? m.side;
        }
        if (m.box.hidden === !!text) m.box.hidden = !text;
        if (text && m.box.textContent !== text) m.box.textContent = text;
        m.button.classList.toggle('left', side === 'left');
      }
      if (menuAnchor && Math.hypot(menuAnchor.label.x - menuAnchor.x, menuAnchor.label.y - menuAnchor.y) > 4) close(); // the map moved away under the list
    },
  };
}

// The labels above the map, one per place with a story.

import { liftClear } from "../photos/photo-pose.js";
import { inside } from "../landscape/boundary.js";
import { normal } from "../landscape/normal.js";
import { texts } from "../texts.js";

const NEAR = 60; // pixels: closer than this they become one pin with a number
// Also when the names would overlap. The sizes are estimated, so nothing has to be measured
const halfWidth = (text) => Math.max(44, Math.max(...text.split("\n").map((line) => line.length)) * 7.5 + 26) / 2;
const textHeight = (text) => (text.includes("\n") ? 40 : 30); // as in main.css
const collides = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < NEAR || (Math.abs(a.x - b.x) < halfWidth(a.name) + halfWidth(b.name) && Math.abs(a.y - b.y) < textHeight((a.y > b.y ? a : b).name) + 4); // a higher label reaches further up, so the height of the lower one counts
const buttonHeight = (m) => textHeight(m.name) + 14; // with the room around it, so you never hit two at once
/** Stacks labels that touch: `bottomY` becomes where the bottom edge goes on the screen. From bottom to top, so they do not jump while turning. */
export function stack(labels) {
  const placed = [];
  for (const m of [...labels].sort((a, b) => b.y - a.y || a.muted - b.muted)) {
    let below; m.bottomY = m.y;
    const touches = (g) => Math.abs(g.x - m.x) < halfWidth(g.name) + halfWidth(m.name) && m.bottomY - buttonHeight(m) < g.bottomY && g.bottomY - buttonHeight(g) < m.bottomY;
    while ((below = placed.find(touches))) m.bottomY = below.bottomY - buttonHeight(below);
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
    const n = normal(rings[0], x, y); const [px, py, pz] = rings[0][0];
    const flat = Math.abs(n[2]) > 1e-6 * Math.hypot(...n); // not upright
    const above = flat && inside([rings.map((ring) => [...ring, ring[0]])], x, y) ? pz - (n[0] * (x - px) + n[1] * (y - py)) / n[2] : null;
    const edges = flat ? rings.flatMap((ring) => ring.map((a, k) => edgeAt(a, ring[(k + 1) % ring.length], x, y))) : [];
    const [edge] = edges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    return { from: years?.[i]?.from ?? -Infinity, to: years?.[i]?.to ?? Infinity, top: Math.max(...rings.flat().map((p) => p[2])), above, edge };
  });
  const compute = (year) => {
    const standing = parts.filter((d) => d.from <= year && year <= d.to);
    const above = standing.flatMap((d) => d.above ?? []);
    if (above.length) return Math.max(0, ...above);
    const [edge] = standing.flatMap((d) => (d.edge ? [d.edge] : [])).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    return Math.max(0, ...(edge ? [edge[1]] : standing.map((d) => d.top)));
  };
  // Asked again every frame, mostly for the same year
  let previous; let height;
  return (year) => {
    if (year !== previous) [previous, height] = [year, compute(year)];
    return height;
  };
}
const make = (tag, properties) => Object.assign(document.createElement(tag), properties);

/** layer: a box over the whole screen that catches no mouse itself. select(place): a label or a name from the list is tapped. pin(): the icon for a group. */
export function makeLabels(layer, { select, pin }) {
  const menu = make("div", { className: "label-menu glass", hidden: true }); menu.setAttribute("role", "group");
  layer.append(menu);
  let labels = []; let menuAnchor = null;

  /** focus: if the list had the focus, give it back to the label. */
  const close = ({ focus = false } = {}) => {
    const was = !menu.hidden; const back = focus && menu.contains(document.activeElement) ? menuAnchor.label.button : null;
    menu.hidden = true; menuAnchor = null; back?.focus(); return was;
  };
  /** anchor: { button, x, y } the list belongs to, x and y move with the map. lines: [{ name, count?, label, select() }]. */
  const openMenu = (anchor, name, lines) => {
    menu.setAttribute("aria-label", name);
    menu.replaceChildren(...lines.map((line) => {
      const button = make("button", { type: "button", onclick: () => { close(); line.select(); } });
      button.append(line.name, ...(line.count ? [make("span", { textContent: line.count })] : []));
      button.setAttribute("aria-label", line.label);
      return button;
    }));
    menu.hidden = false; menuAnchor = { label: anchor, x: anchor.x, y: anchor.y };
    const { offsetWidth: w, offsetHeight: h } = menu;
    menu.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, anchor.x - w / 2))}px`;
    menu.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, anchor.y - 8))}px`;
    menu.firstElementChild.focus();
  };
  const placeLines = (label) => label.group.map(({ place, name }) => ({ name, count: place.count, label: texts.placeWithCount(name.replace("\n", ", "), place.count), select: () => select(place) }));
  addEventListener("pointerdown", (e) => { if (!menu.contains(e.target) && !e.target.closest?.(".label")) close(); });

  return {
    close,
    openList: openMenu,
    /** places: [{ id, name, count, point: { x, y, groundLevel }, height(), whenText(), active }]. height: meters above the ground where the label points. whenText: when the place existed, or empty when it exists in the selected year. active: this place is selected, then red. */
    set(places) {
      close();
      for (const m of labels) m.button.remove();
      labels = places.map((place) => {
        const text = new Text(); const box = make("span", {}); box.append(pin(), text);
        const button = make("button", { type: "button", className: `label${place.active ? " active" : ""}`, hidden: true });
        button.append(box);
        const label = { place, button, text, group: [] };
        button.onclick = () => (label.group.length > 1 ? openMenu(label, texts.placesWithStories, placeLines(label)) : select(place));
        layer.insertBefore(button, menu);
        return label;
      });
    },
    /** Every frame. screenPosition(point) gives pixels; covered are the boxes of the controls, keepFree the polygons a name stays above. tight: the selected name rather disappears than touches something. closest: zooming in further is impossible, so groups fall apart and the labels stack. Reads nothing from the layout. */
    draw(screenPosition, viewWidth, viewHeight, covered, keepFree, tight = false, closest = false) {
      const groups = [];
      for (const m of labels) {
        const whenText = m.place.whenText(); m.muted = !!whenText; m.name = whenText ? `${m.place.name}\n${whenText}` : m.place.name;
      }
      // Places that exist in this year go first. A group is only gray when none of its places exists now. The buttons themselves do not swap, so the tab order stays the same
      for (const m of [...labels].sort((a, b) => a.muted - b.muted)) {
        [m.x, m.y] = screenPosition(m.place.point, m.place.height()); m.bottomY = m.y; m.group = [];
        if (m.x < 0 || m.x > viewWidth || m.y < 0 || m.y > viewHeight) continue;
        const near = !closest && groups.find((g) => collides(g, m));
        if (near) near.group.push(m); else { m.group = [m]; groups.push(m); }
      }
      if (closest) stack(groups);
      const taken = []; // where a label already is
      // The selected place first, then from bottom to top: when a label moves up, the label above it moves too
      for (const m of [...labels].sort((a, b) => b.place.active - a.place.active || b.bottomY - a.bottomY)) {
        const together = m.group.length > 1; const full = together ? `${m.group.length}` : m.name;
        // How many pixels this caption has to go up, or null when there is no room for it
        const fit = (text, touch) => {
          const half = halfWidth(text) + (together ? 10 : 0); /* 10: the pin */ const top = m.bottomY - 15 - textHeight(text);
          const hidden = (higher) => (higher > 0 && top - higher < 0) || covered.some((v) => m.x + half > v.left && m.x - half < v.right && m.bottomY > v.top && top - higher < v.bottom);
          if (touch && tight && m.place.active) return null;
          const box = { left: m.x - half, right: m.x + half, top, bottom: m.bottomY - 15 };
          // A name moves up on a longer stem, the selected place as far as needed. If that fails, rather touch a dot than lose the name. It never goes over another label
          const clear = touch ? 0 : liftClear(box, keepFree, m.place.active ? Infinity : 45);
          const up = clear + liftClear({ ...box, top: top - clear, bottom: box.bottom - clear }, taken);
          return hidden(up) ? null : up;
        };
        // With no room for the year, show only the name. Otherwise the place disappears from the map
        const captions = !m.group.length ? [] : together ? [full] : [full, m.place.name];
        let text = full; let up = null;
        // First try everything lifted, only then at the normal height over a dot
        for (const touch of [false, true]) for (const t of captions) if (up === null && (up = fit(t, touch)) !== null) text = t;
        const free = up !== null;
        if (m.button.hidden === free) m.button.hidden = !free;
        if (!free) continue;
        m.button.classList.toggle("group", together); m.button.classList.toggle("muted", m.muted); m.button.classList.toggle("two", text.includes("\n"));
        const label = together ? texts.showPlaceList(full) : texts.showPlace(full.replace("\n", ", "));
        if (m.text.textContent !== text) m.text.textContent = text;
        if (m.label !== label) m.button.setAttribute("aria-label", m.label = label);
        const bottomY = m.bottomY - up;
        const half = halfWidth(text) + (together ? 10 : 0) - 8; const top = bottomY - 15 - textHeight(text) - 6; // lifting keeps 8 pixels free: beside it that is not needed, above it 6 is added, as in stack
        taken.push([[m.x - half, top], [m.x + half, top], [m.x + half, bottomY - 15], [m.x - half, bottomY - 15]]);
        const where = `translate(${m.x.toFixed(1)}px, ${bottomY.toFixed(1)}px) translate(-50%, calc(-100% - 8px))`;
        if (m.where !== where) m.button.style.transform = m.where = where;
        const post = `${(m.y - bottomY).toFixed(1)}px`;
        if (m.post !== post) m.button.style.setProperty("--post", m.post = post);
        const depth = Math.round(bottomY - viewHeight); // lower on the screen lies in front, so a post passes behind the label below it
        if (m.depth !== depth) m.button.style.zIndex = m.depth = depth;
      }
      if (menuAnchor && Math.hypot(menuAnchor.label.x - menuAnchor.x, menuAnchor.label.y - menuAnchor.y) > 4) close(); // the map moved away under the list
    },
  };
}

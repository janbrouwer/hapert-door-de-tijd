// The dots on the map: where the photographer of a photo stood, with a short cone in the viewing direction.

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

// The drawings in a pin without a photo, on a 20 by 20 area. The viewer draws them and scripts/data.mjs knows from this which names `icon` may hold.
export const ICONS = {
  mill: '<path d="M8 9.5h4l1.6 8H6.4z"/><path d="M10 8 3.6 2.6M10 8l6.4-5.4M10 8 4.6 13M10 8l5.4 5" style="stroke: #fff; stroke-width: 1.7; fill: none"/>',
  church: '<path d="M6.5 1 9.5 6v12h-6V6z"/><path d="M10.5 10.5 14 7.5l3.5 3V18h-7z"/>',
  school: '<path d="M10 3 1.5 7 10 11l8.5-4z"/><path d="M5 10v4.2c1.3 1.2 3 1.8 5 1.8s3.7-.6 5-1.8V10l-5 2.4z"/>',
  house: '<path d="M10 2.5 1.8 9.5H4V17h4.3v-4.5h3.4V17H16V9.5h2.2z"/>',
  tram: '<path d="M5 3.5h10A1.5 1.5 0 0 1 16.5 5v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 14V5A1.5 1.5 0 0 1 5 3.5zM5.5 6v4h9V6zM6 12v1.5h2V12zM12 12v1.5h2V12z" style="fill-rule: evenodd"/><path d="M5 16.3h2.5l-1 2.2H4zM15 16.3h-2.5l1 2.2H16z"/>',
  bell: '<path d="M10 1.8c.8 0 1.3.5 1.3 1.2C14 3.7 15 6 15 8.5c0 3 .8 4.2 1.9 5.2H3.1C4.2 12.7 5 11.5 5 8.5c0-2.5 1-4.8 3.7-5.5 0-.7.5-1.2 1.3-1.2z"/><path d="M8 15h4a2 2 0 0 1-4 0z"/>',
  gate: '<path d="M3 5h4v12H3zM13 5h4v12h-4zM2.5 3h5v1.5h-5zM12.5 3h5v1.5h-5zM8 9h4v1.5H8zM8 13h4v1.5H8z"/>',
};
/** For a place that none of those drawings suits. */
export const PLACE_ICON =
  '<path d="M10 17.5s5.5-5 5.5-9.3a5.5 5.5 0 0 0-11 0c0 4.3 5.5 9.3 5.5 9.3zM10 10.2a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" style="fill-rule: evenodd"/>';

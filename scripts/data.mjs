// Reads data/, checks everything and then makes what may be published; nothing else decides that. It writes:
//   public/data.json              for the viewer
//   SOURCES.md                    readable overview with all credit lines
//   raw/photos-without-place.md   work list for the owner, only when the folder raw/ exists
//
// yarn data     check and make
// yarn check    only check, and see that SOURCES.md is up to date
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, lstatSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join, parse as parsePath } from "node:path";
import { parse } from "yaml";
import { interpretPlace, yearRange, CERTAINTY } from "../src/stories/claims.js";
import { checkViewpoint } from "../src/photos/photo-pose.js";
import { BAG_NUMBER, checkThumbnails, LOCATION_FIELDS, checkLocation, checkShows, unplacedPhotos, isRd, jumpYear, resolveId } from "../src/places/links.js";
import { MODELS } from "../src/landscape/models.js";
import { ICONS } from "../src/places/icons.js";
import { checkCards } from "../src/stories/stories.js";
import { holdsGpsPosition } from "./gps-position.mjs";
import { mayPublishImage } from "./publish-rule.mjs";
import { sourceList } from "./wiki/index.js";
import { isBlock, placeDimensions } from "./place-dimensions.mjs";

const NAMED_BY_VIEWER = ["topotijdreis", "bag", "luchtfoto-pdok"]; // src/ asks for these sources by id
const LICENSES = {
  "CC0-1.0": { text: "Vrij te gebruiken (CC0 1.0)", url: "https://creativecommons.org/publicdomain/zero/1.0/deed.nl" },
  "public-domain": { text: "Publiek domein" },
  "CC-BY-4.0": { text: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/deed.nl" },
  "CC-BY-SA-4.0": { text: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/deed.nl" },
  "CC-BY-SA-3.0": { text: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/deed.nl" },
  "CC-BY-SA-3.0-NL": { text: "CC BY-SA 3.0 NL", url: "https://creativecommons.org/licenses/by-sa/3.0/nl/" },
  "CC-BY-3.0": { text: "CC BY 3.0", url: "https://creativecommons.org/licenses/by/3.0/deed.nl" },
  "CC-BY-SA-2.5": { text: "CC BY-SA 2.5", url: "https://creativecommons.org/licenses/by-sa/2.5/deed.nl" },
  permission: { text: "Gebruikt met toestemming" },
  attribution: { text: "Vrij te gebruiken met bronvermelding" },
  copyright: { text: "Auteursrechtelijk beschermd" },
  unknown: { text: "Rechten onbekend" },
};
const SOURCE_KINDS = ["book", "photo", "map", "dataset", "website", "archive", "newspaper", "excavation", "oral"];
const PLACE_KINDS = ["building", "line", "road", "area", "grounds", "findspot", "event"];
const ABOUT = ["start", "end", "change", "use", "shape", "feature", "status", "construction"];
const LANDSCAPES = ["river", "sand", "open", "fields"];
const SOURCE_FIELDS = ["title", "kind", "creator", "publisher", "year", "url", "license", "attribution", "permission", "image", "contributor", "note", "accessed", "shows", "viewpoint", "yearEstimate", "status", "mentionedIn", "versions"];
// Unknown fields do not go out: a misspelled field would otherwise become public
const PLACE_FIELDS = ["name", "kind", "locality", "location", "wanted", "claims", "shape", "bag", "short", "mapOnly", "related", "extension", "partOf", "photo", "names", "icon"];
const CLAIM_FIELDS = ["about", "when", "text", "source", "certainty", "heading", "short", "circa", "photo", "wanted", "location", "quote", "translation", "underHeading", "value"];
const EVIDENCE_FIELDS = ["points", "lines", "subject", "distances", "subjectMargin", "eyeAboveGround", "focalLength", "center"];
const POINT_FIELDS = ["name", "rd", "nap", "pixel", "error", "margin", "check"];
const LINE_FIELDS = ["name", "from", "to", "pixels", "error", "margin", "check"];
const VALUE_FIELDS = ["property", "number", "unit", "range"];
const DIMENSION_FIELDS = ["number", "unit", "source", "certainty", "text"];
const DIMENSION_UNITS = ["m", "deg", "ratio", "count"]; // a model has no areas, and its heights are above the ground
const UNITS = [...DIMENSION_UNITS, "m2", "m-nap"];
const SIMPLE_BUILDING_KEYS = ["length", "width", "eaves", "ridge", "rotation"]; // a shape without a model
const IN_DATA = ["LICENSE.md", "sources", "area.json", "stories.yaml", "places", "subsurface.yaml", "wanted.yaml"];
const IN_PUBLIC = ["data.json", "images", "landscape", "subsurface", "fonts", "graph.json", "llms.txt", "wiki"];
const ALLOWED_IN_PUBLIC = /^public\/(data\.json|images\/.+|fonts\/.+\.(woff2|txt)|landscape\/((meta|buildings|parcels|addresses|demolished)\.json|trees\/(all|\d+_\d+)\.json|smooth\.bin|\d+\/\d+\/\d+\.(webp|json|height))|subsurface\/(meta\.json|(columns|layers)\.bin)|graph\.json|llms\.txt|wiki\/(index\.html|wiki\.css|bronnen\/index\.html|(plekken|bronnen|verhalen)\/[a-z0-9-]+\/index\.html))$/;
// Every key that may be in a public YAML or in area.json. A new dimension in a model puts its key here.
const KNOWN_KEYS = new Set([
  ...SOURCE_FIELDS, ...PLACE_FIELDS, ...LOCATION_FIELDS, ...CLAIM_FIELDS,
  "from", "date", "what", "where", "detail", "earliest", "latest", "cadastreYear", // permission, shows, when, area
  "eyeHeight", "bearing", "pitch", "tilt", "roll", "focalLength", "center", "provenance", // viewpoint
  "line", "annex", // extension
  "landscape", "code", "text", "officialName", "age", "years", "rationale", "page", "place", // stories, subsurface
  "model", "ownColor", "width", "sidePilasterWidth", "facing", "parts", "length", "rotation", "corner", "style", "eaves", "ridge", "register", "without", "anchor", // shape
  "body", "gableEnd", "gableEndDoor", "doorSide", "backSide", "blindWalls", "gardenWall", "connectingWall", "outbuilding", "outbuildingOpenings", "outbuildingLaneSide", "side", "yard", "lane", "passage", // parts
  "opening", "post", "plate", "dome", "pyramid", "posts", "capping", "gate", "lattice", "gates", // gate posts
  "plinth", "overhang", "raisedGable", "sideNumber", "cornice", "bend", "shoulder", "hip", "front", "back", "chimney", "location", "position", "pilasterPosition", "size", "pilasterSize", "top", "pediment", "openings", "flatShapes", "glazingBarsFrom", "to", "height", "arch", "thickness", "along", "depth",
  "shaft", "spire", "guessedBellOpenings", // parts of the church tower
  "stringCourses", "upperWidth", "upperHeight", "windowHeight", "buttresses", "porch", "portal", "niche", "arches", "panel", "clockFace", "bellOpening", "foot",
  "walls", "roof", "sideWindows", "dormer", "door", "helm", "cement", "pilasters", "mainCornice", "pedimentInsets", "parapet", "surround", "tympanum", "beam", "threshold", "shield", "vase", "uprights", "bell", "sides", // church
  "wall", "taper", "cap", "edge", "tail", "long", "short", "sails", "hub", "angle", "span", "board", "sign", "doors", "windows", "holes", "diamondWindow", // mill
  "darkWall", "lightWall", "collar", "lowerHeight", "woodenDoors", "greenDoors", "oldCap", "currentCap", "woodenTail", "greenTail", "firstSails", "vanBusselSails", "oldDutchSails", "currentSails", // parts of the mill
  "building", "chimneys", "rearAnnex", "shutters", "glazedFront", "canopy", // flat roof
  "wing", "wingWindows", "wingRoof", "secondChimney", "skylight", "frontAnnex", "frontAnnexOpenings", "rightWindow", "sideWall", "halls", "hallCorner", "flatHall", "sideDoor", "connectingRoof", "smokestack", "addedStorey", "rooftopStructure", "wideChimney", "upperSeries", "lowerPositions", // factory
  "aisles", "crossGables", "confessional", "northConfessional", "ridgeTurret", "dormers", "oldFront", "chapel", "chapelRoof", "choirAnnexes", "aisleWindows", "frontAnnexWindows", "chapelWindows", "choirAnnexWindows", "northChoirAnnexWindows", "guessedWindows", "guessedFrontAnnexWindows", // parts of the Sint-Severinus church
  "outline", "ridgeLine", "attachedTo", "house", "rearWing", "bayWindow", "connectingCorridor", "oldOutbuilding", "adjoiningRoof", "sideWallWindows", "cellarWindow", "guessedRearWingWindows", "outbuildingWindows", // wings and the parts of the rectory
  "whiteSides", "whiteFrom", "mainWing", "entranceSection", "entranceRear", "northwestWing", "kindergartenWing", "kindergartenCorridor", "southExtension", "southeastExtension", "gym", "streetWindows", "entranceDoor", // parts of the Marnix school
  "firstSchool", "mainBuilding", "centerSection", "northChimney", "southChimney", "gableChimney", "northWing", "southWing", "northWingRear", "southWingRear", "frontWindows", "centerSectionWindows", "statueOfMary", "northWingWindows", "southWingWindows", "gableEndWindows", // parts of the Maria school
  "u", "v", "gabledBay", "nave", "choir", "apse",
  "explanation", "track", "gauge", "sections", "points", "sidePilasterPositions", "sizes", "locomotive", "carriage", "closed", "open", "wheelbase", "wheelDiameter", "trams", "vehicles", "boiler", "inventedLocomotiveDetails", "inventedCarriageDetails", "wagon", "inventedWagonDetails", // tram
]);
// These are allowed at one place only: the folder under data/, then the path within the record, with [] for an item of a list
const PLACED_KEYS = new Map(Object.entries({
  permission: "sources:permission", status: "sources:status", mentionedIn: "sources:mentionedIn", // permission only where forViewer removes it
  evidence: "sources:viewpoint.evidence", value: "places:claims.[].value", dimensions: "places:shape.dimensions",
}));
const OWN_CHECK = ["evidence", "value", "dimensions"]; // blocks whose own check refuses every unknown key
const TEXT_KEYS = ["text", "heading", "short", "wanted", "name", "creator", "note", "title", "publisher", "url", "attribution", "locality", "description", "contributor", "rationale", "officialName", "age", "years", "code", "page", "accessed", "provenance", "explanation", "quote", "translation"];
const STORY_FIELDS = ["year", "title", "text", "landscape", "source", "place"];
const LAYER_FIELDS = ["code", "name", "text", "officialName", "age", "years", "from", "rationale", "source", "page"];
const WANTED_FIELDS = ["text"];
const AREA_FIELDS = ["name", "cadastreYear"];
const DATE = /^(\d{4})-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/; // only for the year of a source

const errors = [];
const error = (file, text) => errors.push(`${file}: ${text}`);

/** The three text keys that hold something else at one place: more pages of a layer, the years of a part and the sizes of the short beam of a mill. */
const isOtherThanText = (key, value, path, f) => (key === "page" && Array.isArray(value) && value.every((x) => typeof x === "string"))
  || (key === "years" && f.startsWith("data/places/")) || path.join(".") === "shape.tail.short";

/** What becomes public has only known keys: otherwise a stray name goes along unseen. */
function checkKeys(value, f, path = []) {
  if (!value || typeof value !== "object") return;
  for (const [key, v] of Object.entries(value)) {
    const here = [...path, Array.isArray(value) ? "[]" : key];
    if (!Array.isArray(value)) {
      const known = PLACED_KEYS.has(key) ? PLACED_KEYS.get(key) === `${f.split("/")[1]}:${here.join(".")}` : KNOWN_KEYS.has(key);
      if (known && OWN_CHECK.includes(key)) continue;
      if (!known) error(f, `unknown field "${key}"`);
      else if (key === "when" || key === "year") when(v, f, key);
      else if (TEXT_KEYS.includes(key) && typeof v !== "string" && !isOtherThanText(key, v, here, f)) error(f, `"${key}" must be text, not empty, a number, a list or a block`);
    }
    checkKeys(v, f, here);
  }
}

function checkPrivateReference(text, file) {
  if (file.startsWith("data") && text.includes("private/")) error(file, "a public file never refers to private/");
}

const MAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+/u;
// Ten digits from 0, or +31 and nine, with at most a space, dash, slash or bracket between two digits
const PHONE = /(?<![\p{L}\p{N}_]|\d[.,])(?:(?:\+31|0031) ?(?:\(0\))?|0(?=[ )-]*[1-9]))(?:(?: ?[-)/\u2013]? ?)\d){9}(?![\p{L}\p{N}_]|[.,]\d)/u;

/** A pasted text must not bring the mail address or phone number of a private person into the public data. */
function checkContactDetails(value, file, key = "") {
  if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) checkContactDetails(v, file, key ? `${key}.${k}` : k);
  if (typeof value !== "string") return;
  // the digits of a web address or a date are no phone number
  // a pasted number may hold a non-breaking space or a line break
  const match = value.match(MAIL) ?? value.replace(/[^\S ]/g, " ").replace(/https?:\/\/\S+|\b\d\d[-/]\d\d[-/]\d{4}\b/g, "_").match(PHONE);
  if (match) error(file, `"${key}" holds a mail address or phone number`);
}

function read(file) {
  try {
    const text = readFileSync(file, "utf8");
    checkPrivateReference(text, file);
    const content = parse(text);
    if (file.startsWith("data")) { checkKeys(content, file); checkContactDetails(content, file); }
    return content;
  } catch (e) { error(file, `cannot read the file (${e.message.split("\n")[0]})`); return undefined; }
}
function readFolder(folder) {
  const names = readdirSync(folder).filter((f) => f !== ".DS_Store");
  for (const f of names) if (!f.endsWith(".yaml")) error(join(folder, f), "does not belong here, only .yaml files");
  return Object.fromEntries(names.filter((f) => f.endsWith(".yaml")).sort().map((f) => {
    const id = parsePath(f).name;
    if (!/^[a-z0-9-]+$/.test(id)) error(join(folder, f), "use only lowercase letters, digits and hyphens in the file name");
    return [id, read(join(folder, f))];
  }).filter(([, content]) => content));
}

/** A full date is allowed too: the year counts for the timeline, the date stays readable. */
function when(value, file, field = "when") {
  if (value === undefined || Number.isFinite(value)) return { when: value };
  if (typeof value === "string" && DATE.test(value)) return { when: Number(value.slice(0, 4)), date: value };
  if (field === "year" && typeof value === "string" && MONTH.test(value)) return { when: Number(value.slice(0, 4)) };
  const parts = value && typeof value === "object" && !Array.isArray(value) ? Object.entries(value) : [];
  if (parts.length && parts.every(([k, v]) => (k === "earliest" || k === "latest") && Number.isFinite(v))) {
    if (value.earliest > value.latest) error(file, `earliest (${value.earliest}) is after latest (${value.latest})`);
    return { when: value };
  }
  error(file, `"${field}" must be a year, ${field === "year" ? "a year and month (1970-06), " : ""}a date (1897-07-07) or { earliest, latest }, not ${JSON.stringify(value)}`);
  return {};
}

/** The same photo somewhere else: a short name for the link and the address. */
function checkVersions(versions, f) {
  if (versions === undefined) return;
  const good = (v) => v && typeof v.name === "string" && v.name.trim() && v.name.length <= 40 && /^https?:\/\//.test(v.url) && Object.keys(v).every((key) => ["name", "url"].includes(key));
  if (!(Array.isArray(versions) && versions.length && versions.every(good))) error(f, '"versions" must be a list of { name, url }: name is at most 40 characters, url starts with http:// or https://');
}

/** The estimated year of a photo without a year: to put it in order, not a fact. */
function checkYearEstimate(source, f) {
  const g = source.yearEstimate;
  if (g === undefined) return;
  if (source.kind !== "photo") error(f, "\"yearEstimate\" is only possible for a photo");
  if (source.year !== undefined) error(f, "\"yearEstimate\" cannot go together with \"year\"");
  const years = [g?.earliest, g?.year, g?.latest];
  const good = years.every(Number.isInteger) && years[0] <= years[1] && years[1] <= years[2] && typeof g.text === "string" && g.text
    && Object.keys(g).every((field) => ["year", "earliest", "latest", "text"].includes(field));
  if (!good) error(f, "\"yearEstimate\" has only year, earliest, latest and text: whole years with earliest, year and latest in order, and the reason in text");
}

/** The measurement behind a viewpoint: control points, straight edges and where the search for the camera starts. */
function checkEvidence(evidence, f) {
  const location = "viewpoint.evidence: ";
  if (!isBlock(evidence)) return error(f, `${location}must be a block`);
  const numbers = (v, count) => Array.isArray(v) && v.length === count && v.every(Number.isFinite);
  const positive = (v) => Number.isFinite(v) && v > 0;
  const withMargin = (v, count) => numbers(v, count) && v.at(-1) > 0;
  const need = (good, field, form, at = "") => { if (!good) error(f, `${location}${at}"${field}" must be ${form}`); };
  const optional = (v, test) => v === undefined || test(v);
  checkFields(evidence, EVIDENCE_FIELDS, location, f);
  const { points, lines, subject, distances } = evidence;
  if (points === undefined && lines === undefined) error(f, `${location}"points" or "lines" is missing`);
  need(isRd(subject), "subject", "[x, y] in RD meters");
  need(Array.isArray(distances) && distances.length && distances.every(positive), "distances", "a list of numbers above 0, in meters");
  need(optional(evidence.subjectMargin, positive), "subjectMargin", "a number above 0, in meters");
  need(optional(evidence.eyeAboveGround, (v) => withMargin(v, 2)), "eyeAboveGround", "[meters, margin]");
  need(optional(evidence.focalLength, (v) => withMargin(v, 2)), "focalLength", "[pixels, margin]");
  need(optional(evidence.center, (v) => withMargin(v, 3)), "center", "[x, y, margin]");
  /** What a point and a line share. Returns the usable entries, each with where it is. */
  const entries = (list, name, fields) => {
    if (list === undefined) return [];
    if (!(isListOfBlocks(list) && list.length)) { need(false, name, "a list of blocks"); return []; }
    return list.map((entry, i) => {
      const at = `${name} ${i + 1}: `;
      checkFields(entry, fields, `${location}${at}`, f);
      need(entry.name && typeof entry.name === "string", "name", "a text", at);
      need(positive(entry.error), "error", "a number above 0, in pixels", at);
      need(optional(entry.margin, positive), "margin", "a number above 0, in meters", at);
      need(optional(entry.check, (v) => v === true), "check", "true, or left out", at);
      return [entry, at];
    });
  };
  for (const [{ rd, nap, pixel }, at] of entries(points, "points", POINT_FIELDS)) {
    need(isRd(rd), "rd", "[x, y] in RD meters", at);
    need(Number.isFinite(nap), "nap", "a number, in meters NAP", at);
    need(Array.isArray(pixel) && pixel.length === 2 && pixel.every((n) => n === null || Number.isFinite(n)) && pixel.some(Number.isFinite), "pixel", "[x, y], with null for at most one of the two", at);
  }
  for (const [line, at] of entries(lines, "lines", LINE_FIELDS)) {
    for (const end of ["from", "to"]) need(numbers(line[end], 3) && isRd(line[end].slice(0, 2)), end, "[x, y, nap], in RD meters and meters NAP", at);
    need(Array.isArray(line.pixels) && line.pixels.length && line.pixels.every((p) => numbers(p, 2)), "pixels", "a list of [x, y]", at);
  }
}

function checkSources(sources, places) {
  for (const [id, source] of Object.entries(sources)) {
    const f = `data/sources/${id}.yaml`;
    const isLead = source.status === "lead";
    if (source.status !== undefined && !isLead) error(f, "status can only be \"lead\", for a source that is not consulted yet");
    if (source.mentionedIn !== undefined && !isLead) error(f, "\"mentionedIn\" is only possible with \"status: lead\"");
    if (isLead) {
      checkText(source, ["title", "mentionedIn"], "", f);
      for (const field of ["image", "viewpoint", "shows"]) if (source[field] !== undefined) error(f, `a lead cannot have "${field}", nobody consulted it yet`);
    }
    for (const field of isLead ? ["title", "mentionedIn"] : ["title", "kind", "license", "attribution"]) if (!source[field]) error(f, `"${field}" is missing`);
    for (const field of Object.keys(source)) if (!SOURCE_FIELDS.includes(field)) error(f, `unknown field "${field}"`);
    if (source.kind && !SOURCE_KINDS.includes(source.kind)) error(f, `kind "${source.kind}" does not exist, choose from: ${SOURCE_KINDS.join(", ")}`);
    if (source.license && !LICENSES[source.license]) error(f, `license "${source.license}" does not exist, choose from: ${Object.keys(LICENSES).join(", ")}`);
    if (source.url && !/^https?:\/\//.test(source.url)) error(f, "url must start with http:// or https://");
    if (source.license === "permission" && !(source.permission?.from && source.permission?.date)) error(f, "license \"permission\" needs permission.from and permission.date");
    for (const image of [source.image ?? []].flat()) {
      if (typeof image !== "string" || image !== basename(image) || image.startsWith(".")) error(f, `image "${image}" must be a file name only`);
      else if (!statSync(join("public/images", image), { throwIfNoEntry: false })?.isFile()) {
        const exists = existsSync(join("public/images", image));
        // A source that may not be published keeps the name of its image, the file itself stays out of the repository
        if (exists || mayPublishImage(source)) error(f, `public/images/${image} ${exists ? "is not a file" : "does not exist"}`);
      }
    }
    when(source.year, f, "year");
    checkYearEstimate(source, f);
    checkVersions(source.versions, f);
    if (source.accessed !== undefined && !DATE.test(source.accessed)) error(f, "accessed must be a date, such as 2027-01-15");
    for (const text of checkShows(source, { places, sources })) error(f, text);
    if (Array.isArray(source.shows)) source.shows.forEach((t, i) => refuseLead(t?.source, sources, `shows ${i + 1}: `, f));
    if (source.viewpoint?.evidence !== undefined) checkEvidence(source.viewpoint.evidence, f);
    for (const text of checkViewpoint(source)) error(f, text);
  }
}

/** Every public image file and thumbnail must belong to sources that all may publish it. */
function checkImages(sources) {
  const known = new Set(Object.values(sources).flatMap((b) => [b.image ?? []].flat()));
  const names = (folder) => (existsSync(folder) ? readdirSync(folder).filter((f) => !f.startsWith(".")) : []);
  // only in images/ is "thumbnails" expected: one inside thumbnails/ is a stray like any other
  const images = names("public/images").filter((f) => f !== "thumbnails");
  for (const f of images) if (!known.has(f)) error(`public/images/${f}`, "belongs to no source");
  // pipeline/thumbnails.py puts the hash of the image in the thumbnail
  const isCurrent = (f) => readFileSync(`public/images/thumbnails/${f}`).includes(createHash("sha1").update(readFileSync(`public/images/${f}`)).digest("hex"));
  const thumbnails = names("public/images/thumbnails");
  for (const [f, text] of checkThumbnails(images, thumbnails, isCurrent)) error(`public/images/thumbnails/${f}`, text);
  // any, not all: an open source does not clear a file that a restricted source names too
  const withheld = new Set(Object.values(sources).filter((b) => !mayPublishImage(b)).flatMap((b) => [b.image ?? []].flat()));
  for (const [folder, files] of [["public/images", images], ["public/images/thumbnails", thumbnails]]) {
    for (const f of files) {
      if (withheld.has(f)) error(`${folder}/${f}`, "image of a source that may not be published");
      if (statSync(`${folder}/${f}`, { throwIfNoEntry: false })?.isFile() && holdsGpsPosition(readFileSync(`${folder}/${f}`))) errors.push(`"${folder}/${f}" holds a GPS position: remove the metadata`);
    }
  }
}

/** The viewer and the wiki send a reader of a withheld photo to its source, so there must be a link. */
function checkWithheldImageLinks(sources) {
  for (const [id, source] of Object.entries(sources)) {
    if (source.image && !mayPublishImage(source) && !source.url) error(`data/sources/${id}.yaml`, `source "${id}" has a withheld image and no link: add "url" with the page where it can be seen`);
  }
}

/** Everything in public/ ends up on the site. */
function checkPublic(folder = "public") {
  if (!existsSync(folder)) return;
  for (const d of readdirSync(folder, { withFileTypes: true })) {
    const f = `${folder}/${d.name}`;
    if (d.isSymbolicLink()) error(f, "a symlink is not allowed in public/");
    else if (d.name === ".DS_Store" && d.isFile()) continue;
    else if (d.name.startsWith(".")) error(f, "a hidden file is not allowed in public/");
    else if (folder === "public" && !IN_PUBLIC.includes(d.name)) error(f, `does not belong here, public/ only holds: ${IN_PUBLIC.join(", ")}`);
    else if (d.isDirectory()) checkPublic(f);
    else if (!ALLOWED_IN_PUBLIC.test(f)) error(f, "does not belong here, an image belongs in public/images/, with a source");
  }
}

function refuseSymlinks(path) {
  const kind = lstatSync(path, { throwIfNoEntry: false });
  if (kind?.isSymbolicLink()) error(path, "a symlink is not allowed in data/");
  else if (kind?.isDirectory()) for (const f of readdirSync(path)) refuseSymlinks(join(path, f));
}

function checkFields(block, fields, location, f) {
  for (const field of Object.keys(block)) if (!fields.includes(field)) error(f, `${location}unknown field "${field}"`);
}

const isListOfBlocks = (v) => Array.isArray(v) && v.every(isBlock);

function readList(f) {
  const list = read(f) ?? [];
  if (isListOfBlocks(list)) return list;
  error(f, "must be a list of blocks");
  return [];
}

/** What nobody read yet proves nothing. */
function refuseLead(source, sources, location, f) {
  for (const id of [source ?? []].flat()) if (sources[id]?.status === "lead") error(f, `${location}source "${id}" is a lead, nothing may cite it before it is consulted`);
}

function checkPhoto(photo, sources, f) {
  refuseLead(photo, sources, "photo: ", f);
  if (photo !== undefined && !(Object.hasOwn(sources, photo) && sources[photo].image)) error(f, `photo "${photo}" is not a source with an image`);
}

function checkSource(source, sources, f, location = "") {
  if (!source) return error(f, `${location}a claim without a source is not possible`);
  refuseLead(source, sources, location, f);
  for (const id of [source].flat()) if (typeof id !== "string" || !sources[id]) error(f, `${location}source "${id}" does not exist in data/sources/`);
}

function checkCertainty(value, location, f) {
  if (!(value in CERTAINTY)) error(f, `${location}certainty "${value}" does not exist, choose from: ${Object.keys(CERTAINTY).join(", ")}`);
}

const checkUnit = (unit, units, location, f) => { if (!units.includes(unit)) error(f, `${location}unit "${unit}" is not possible here, choose from: ${units.join(", ")}`); };

function checkValue(value, location, f) {
  if (!isBlock(value)) return error(f, `${location}must be a block`);
  const { property, number, unit, range } = value;
  checkFields(value, VALUE_FIELDS, location, f);
  if (typeof property !== "string" || !/^[a-z][A-Za-z0-9]*(\.[a-z][A-Za-z0-9]*)*$/.test(property)) error(f, `${location}"property" must be the name of a dimension or a camelCase word, such as roof.ridge or groundLevel`);
  if (!Number.isFinite(number)) error(f, `${location}"number" must be a number`);
  checkUnit(unit, UNITS, location, f);
  if (range !== undefined && !(Array.isArray(range) && range.length === 2 && range.every(Number.isFinite) && range[0] <= number && number <= range[1])) error(f, `${location}"range" is [low, high] with the number inside`);
}

/** Checks `dimensions` and returns the shape the model reads, a copy. */
function checkDimensions(shape, sources, f) {
  if (!isBlock(shape.dimensions)) { error(f, "shape.dimensions: must be a block"); return { ...shape, dimensions: undefined }; }
  const isKnown = (name) => name.split(".").every((key) => KNOWN_KEYS.has(key)); // checkDimensionNames reports the others
  const taken = new Set();
  const placed = placeDimensions({ ...shape, dimensions: Object.fromEntries(Object.entries(shape.dimensions).filter(([name]) => isKnown(name))) }, (name) => taken.add(name));
  for (const [name, dimension] of Object.entries(shape.dimensions)) {
    const location = `shape.dimensions.${name}: `;
    if (!isBlock(dimension)) { error(f, `${location}must be a block`); continue; }
    const { number, unit, source, certainty, text } = dimension;
    checkFields(dimension, DIMENSION_FIELDS, location, f);
    const isNumbers = (v, depth = 0) => Number.isFinite(v) || (depth < 2 && Array.isArray(v) && v.length > 0 && v.every((x) => isNumbers(x, depth + 1)));
    if (!isNumbers(number)) error(f, `${location}"number" must be a number, a list of numbers or a list of lists`);
    checkUnit(unit, DIMENSION_UNITS, location, f);
    checkSource(source, sources, f, location);
    checkCertainty(certainty, location, f);
    if (!text || typeof text !== "string") error(f, `${location}"text" is missing or not a text`);
    if (taken.has(name)) error(f, `${location}this key is also written as a plain number, keep one of the two`);
  }
  return { ...placed, dimensions: shape.dimensions };
}

function checkDimensionNames({ dimensions = {} }, keys, f) {
  for (const name of Object.keys(dimensions)) if (!keys.has(name)) error(f, `shape.dimensions.${name}: is no key that the model reads`);
}

/** The shape as it is, but `keys` collects the path of every size that is read, as `dimensions` names it: without `parts`. The name of a part or block is no size. */
// shortcut: a key the model only unpacks or copies with a spread counts as read (`dome` next to `pyramid`; a part with `attachedTo` in `wings`), list the keys per model when that hides a mistake
function recordKeys(block, keys, path = [], isParts = false) {
  return new Proxy(block, {
    get(target, key) {
      const value = target[key];
      const toParts = key === "parts" && !path.length;
      const here = toParts ? path : [...path, String(key)];
      if (isBlock(value)) return recordKeys(value, keys, here, toParts);
      if (!isParts && !toParts) keys.add(here.join("."));
      return value;
    },
  });
}

/** A model the viewer cannot build stops the whole page: try it here already. */
function checkModel(shape, f) {
  if (!Object.hasOwn(MODELS, shape.model)) return error(f, `shape.model "${shape.model}" does not exist, choose from: ${Object.keys(MODELS).join(", ")}`);
  if (![undefined, true, false, "gray"].includes(shape.ownColor)) error(f, "shape.ownColor must be true, false or gray");
  const keys = new Set(); // the model itself knows best which keys it has
  try {
    const { faces } = MODELS[shape.model](0, 0, recordKeys(shape, keys));
    if (!faces.every(([, ...rings]) => rings.flat(2).every(Number.isFinite))) error(f, "shape: the model gives a point that is not a number, is a dimension missing?");
  } catch (e) { return error(f, `shape: the model cannot be built (${e.message})`); }
  checkDimensionNames(shape, keys, f);
}

function checkText(block, fields, location, f) {
  for (const field of fields) if (block[field] !== undefined && typeof block[field] !== "string") error(f, `${location}"${field}" must be text, not a number, list or block`);
}

/** On a part or a tram a block, in subsurface.yaml `years` is a text. */
function checkYears(j, location, f) {
  if (j !== undefined && !(j && typeof j === "object" && !Array.isArray(j) && Object.entries(j).every(([k, v]) => (k === "from" || k === "to") && Number.isInteger(v)) && !(j.from > j.to))) error(f, `${location}"years" is { from, to } in whole years, with from not after to`);
}

function makePlaces(places, sources, { cadastreYear, storyYears }) {
  return Object.entries(places).map(([id, raw]) => {
    const f = `data/places/${id}.yaml`;
    const o = raw.shape?.dimensions === undefined ? raw : { ...raw, shape: checkDimensions(raw.shape, sources, f) };
    if (BAG_NUMBER.test(id)) error(f, "a file name of 16 digits looks like a BAG number, give the place a name");
    if (!o.name) error(f, "\"name\" is missing");
    if (!PLACE_KINDS.includes(o.kind)) error(f, `kind "${o.kind}" does not exist, choose from: ${PLACE_KINDS.join(", ")}`);
    checkFields(o, PLACE_FIELDS, "", f);
    if (o.names !== undefined) {
      const isGood = (n) => n && typeof n.name === "string" && n.name && Object.keys(n).every((k) => ["name", "from", "to"].includes(k)) && [n.from, n.to].some((j) => j !== undefined) && [n.from, n.to].every((j) => j === undefined || Number.isInteger(j)) && !(n.from > n.to);
      const overlap = (a, b) => (a.from ?? -Infinity) <= (b.to ?? Infinity) && (b.from ?? -Infinity) <= (a.to ?? Infinity);
      if (!(Array.isArray(o.names) && o.names.length && o.names.every(isGood))) error(f, "names must be a list of { name, from, to }: fill in from and to as whole years, at least one of the two, and from may not be later than to");
      else if (o.names.some((a, i) => o.names.slice(i + 1).some((b) => overlap(a, b)))) error(f, "names: the years of two names overlap");
    }
    checkFields(o.location ?? {}, LOCATION_FIELDS, "location: ", f);
    if (o.related !== undefined && !Array.isArray(o.related)) error(f, "related must be a list of ids, such as [tramstation-de-zwaan]");
    else for (const [i, other] of (o.related ?? []).entries()) {
      if (!(typeof other === "string" && other !== id && Object.hasOwn(places, other))) error(f, `related: "${other}" must be the id of another place`);
      else if (o.related.indexOf(other) !== i) error(f, `related: "${other}" is listed twice`);
    }
    if (o.partOf !== undefined) {
      if (!(o.bag || o.location?.rd)) error(f, "partOf is only possible for a place that is on the map itself: fill in bag or location.rd");
      const whole = typeof o.partOf === "string" && o.partOf !== id && Object.hasOwn(places, o.partOf) ? places[o.partOf] : null;
      if (!whole || whole.partOf !== undefined || !(whole.bag || whole.location?.rd)) error(f, `partOf: "${o.partOf}" must be the id of another place on the map, and that place may not have a partOf itself`);
    }
    checkPhoto(o.photo, sources, f);
    if (o.icon !== undefined && !Object.hasOwn(ICONS, o.icon)) error(f, `icon "${o.icon}" does not exist, choose from: ${Object.keys(ICONS).join(", ")}`);
    if (o.claims != null && !isListOfBlocks(o.claims)) { error(f, "\"claims\" must be a list of blocks"); return null; }
    if (!o.claims?.length) { error(f, "at least one claim is needed"); return null; }
    const point = o.location?.rd;
    if (point && !isRd(point)) error(f, "location.rd must be [x, y] in RD meters");
    if (o.bag !== undefined && !(typeof o.bag === "string" && BAG_NUMBER.test(o.bag))) error(f, "bag must be a number of 16 digits, in quotes");
    if (o.extension !== undefined) {
      const { from, line, ...rest } = o.extension ?? {};
      if (o.bag === undefined || o.shape !== undefined) error(f, "extension is only possible for a building with bag and without shape");
      if (!(Number.isInteger(from) && Array.isArray(line) && line.length === 2 && line.every(isRd) && String(line[0]) !== String(line[1]) && !Object.keys(rest).length)) error(f, "extension is { from, line }: from a whole year, line two different points [x, y] in RD meters");
    }
    const { register, anchor } = o.shape ?? {};
    if ((register !== undefined || anchor !== undefined) && (o.bag === undefined || !o.shape.model)) error(f, "shape.register and shape.anchor are only possible for a building with bag and shape.model");
    if (register !== undefined) {
      const { from, without, ...rest } = register ?? {};
      if (!(Number.isInteger(from) && Array.isArray(without) && without.every((ring) => Array.isArray(ring) && ring.length >= 3 && ring.every(isRd)) && !Object.keys(rest).length)) error(f, "shape.register is { from, without }: \"from\" is a whole year, \"without\" is a list of outlines of at least three points [x, y] each, in RD meters");
    }
    if (anchor !== undefined && !isRd(anchor)) error(f, "shape.anchor is a point [x, y] in RD meters, such as [145595.5, 375712]");
    const meters = o.location?.margin;
    if (meters !== undefined && !(typeof meters === "number" && meters > 0)) error(f, "location.margin must be a number above 0, in meters");
    for (const [name, d] of Object.entries(o.shape?.parts ?? {})) {
      if (!d || typeof d !== "object") { error(f, `shape.parts.${name}: is empty or not a block with fields`); continue; }
      if (!d.text) error(f, `shape.parts.${name}: "text" is missing`);
      checkCertainty(d.certainty, `shape.parts.${name}: `, f);
      checkSource(d.source, sources, f, `shape.parts.${name}: `);
      checkYears(d.years, `shape.parts.${name}: `, f);
    }
    for (const t of o.shape?.trams ?? []) checkYears(t.years, `shape.trams "${t.name}": `, f);
    if (o.shape?.model) {
      if (meters === undefined && o.bag === undefined) error(f, "a model without bag needs location.margin, in meters");
      checkModel(o.shape, f);
    } else if (o.shape) checkDimensionNames(o.shape, new Set(SIMPLE_BUILDING_KEYS), f);
    const claims = (o.claims ?? []).map((b) => {
      checkFields(b, CLAIM_FIELDS, "claims: ", f);
      if (!ABOUT.includes(b.about)) error(f, `"about: ${b.about}" does not exist, choose from: ${ABOUT.join(", ")}`);
      checkCertainty(b.certainty, "", f);
      if (!b.text) error(f, "every claim needs a \"text\"");
      checkPhoto(b.photo, sources, f);
      checkSource(b.source, sources, f, `claim "${b.heading ?? b.text}": `);
      if (b.value !== undefined) checkValue(b.value, `claim "${b.heading ?? b.text}": value: `, f);
      if (b.about === "construction" && !b.short) error(f, "with \"about: construction\", \"short\" is missing. Fill in the text that goes on the card");
      const { quote, translation } = b;
      if (![quote, translation].every((t) => t === undefined) && ![quote, translation].every((t) => typeof t === "string" && t)) error(f, "\"quote\" and \"translation\" are text and always go together");
      if (b.location !== undefined) checkLocation(b.location, (t) => error(f, t));
      return { ...b, ...when(b.when, f) };
    });
    for (const text of checkCards({ ...o, claims }, cadastreYear, storyYears)) error(f, text);
    return errors.length ? null : interpretPlace({ id, ...o, claims });
  }).filter(Boolean);
}

function makeStories(stories, sources, places) {
  const f = "data/stories.yaml";
  for (const m of stories) {
    checkFields(m, STORY_FIELDS, "", f);
    if (typeof m.year !== "number" || !m.title || !(m.text || m.place !== undefined)) error(f, "every story needs year, title and text, or \"place\" instead of text");
    if (m.place !== undefined) {
      if (m.text !== undefined) error(f, "\"text\" is not possible for a story with \"place\": it would show nowhere");
      // The raw places: the checked ones only come after the stories, because they need the story years
      const claims = typeof m.place === "string" && Object.hasOwn(places, m.place) ? [places[m.place].claims].flat() : [];
      const tellsIt = (b) => { const years = b?.heading && yearRange(when(b.when, f).when); return years && jumpYear(b.about, years) === m.year; };
      if (!claims.some(tellsIt)) error(f, `place "${m.place}" must be a public place with a claim with a "heading" in ${m.year}`);
      else if (places[m.place].mapOnly) error(f, `place "${m.place}" has "mapOnly": then the story is not in the timeline`);
    }
    if (!LANDSCAPES.includes(m.landscape)) error(f, `landscape "${m.landscape}" does not exist, choose from: ${LANDSCAPES.join(", ")}`);
    checkSource(m.source, sources, f, `story ${m.year}: `);
    if (stories.filter((x) => x.year === m.year).length > 1) error(f, `there are two stories in ${m.year}, merge them`); // the year is the id of the card
    if (String(m.title).length > 20) error(f, `the title "${m.title}" goes on a card, at most 20 characters`);
  }
  return [...stories].sort((a, b) => a.year - b.year);
}

/** Every layer that occurs in the area must be in the table: otherwise it silently stays in every year. */
function checkSubsurface(layers, sources) {
  const f = "data/subsurface.yaml";
  for (const r of layers) {
    checkFields(r, LAYER_FIELDS, "", f);
    if (!r.code || !r.name || !r.officialName || !r.age || !r.text || (r.from !== undefined && typeof r.from !== "number")) error(f, `${r.code} needs code, name, officialName, age and text, and from is a year`);
    checkSource(r.source, sources, f, `layer "${r.code}": `);
  }
  const meta = "public/subsurface/meta.json";
  if (existsSync(meta)) for (const { code } of JSON.parse(readFileSync(meta, "utf8")).units) if (!layers.some((r) => r.code === code)) error(f, `layer "${code}" from ${meta} is missing`);
  return layers;
}

const md = (t) => String(t ?? "").replace(/\|/g, "\\|").replace(/\s+/g, " "); // text in a table cell

function makeOverview(sources) {
  const license = (b) => { const l = LICENSES[b.license]; return l.url ? `[${l.text}](${l.url})` : l.text; };
  const row = (id, b) => `| ${b.url ? `[${md(b.title)}](${b.url})` : md(b.title)} | ${md(b.attribution)}${b.versions ? ` (ook: ${b.versions.map((v) => `[${md(v.name)}](${v.url})`).join(", ")})` : ""} | ${license(b)} | \`${id}\` |`;
  const head = "| Bron | Naamsvermelding | Rechten | Onze eigen code |\n| --- | --- | --- | --- |";
  const [mapData, historical] = sourceList(sources, { group: (title, rows) => `## ${title}\n\n${head}\n${rows.join("\n")}`, row });
  return `# Bronnen en naamsvermelding

<!-- Dit bestand wordt gemaakt door yarn data. Pas data/sources/ aan, niet dit bestand. -->

Dit zijn de bronnen van de site. Een bron kan hier ook al staan terwijl we hem nog niet hebben gebruikt.

${mapData}

We hebben de kaartgegevens bewerkt: alleen dit gebied is overgenomen, de vormen zijn eenvoudiger gemaakt en alles is geschikt gemaakt voor deze site.

${historical}

## Software

De site gebruikt de software [three.js](https://threejs.org) (MIT-licentie) en [3DTilesRendererJS](https://github.com/NASA-AMMOS/3DTilesRendererJS) (Apache-2.0-licentie).
`;
}

/** The public photos that still need a location, first those whose location is already known in words. */
function makeWorkList(sources, places) {
  const description = (b) => (b.shows ?? []).map((t) => t.location.description).join(", ");
  // Commons sometimes gives the year of upload
  const year = (b) => (b.year !== undefined ? `${b.year}${b.note?.includes("kan de uploaddatum zijn") ? "?" : ""}` : b.yearEstimate ? `around ${b.yearEstimate.year}` : "");
  const all = unplacedPhotos(sources, places).filter(([, b]) => b.status !== "lead"); // nobody saw a lead yet
  const located = all.filter(([, b]) => description(b)).sort(([, a], [, b]) => description(a).localeCompare(description(b), "nl", { numeric: true }));
  const unlocated = all.filter(([, b]) => !description(b));
  const table = (title, photos, location) => `## ${title} (${photos.length})

| Id | Year | Photo |${location ? " Location |" : ""}
| --- | --- | --- |${location ? " --- |" : ""}
${photos.map(([id, b]) => `| \`${id}\` | ${year(b)} | ${b.url ? `[${md(b.title)}](${b.url})` : md(b.title)} |${location ? ` ${md(description(b))} |` : ""}`).join("\n")}`;
  return `# Photos without a location (${all.length})

\`yarn data\` makes this list, so do not edit it. A photo leaves the list when you fill in a \`what\` under \`shows\` of the source, or put \`shows: []\` when you leave the photo unlinked on purpose. A year with a question mark may be the year of upload.

${table("Address or description known, not yet linked to a building or place", located, true)}

${table("Location still unknown", unlocated)}
`;
}

/** The landscape must say from which sources it was made, otherwise the credit is not right. */
function checkLandscape(sources) {
  const f = "public/landscape/meta.json";
  if (!existsSync(f)) return;
  const meta = JSON.parse(readFileSync(f, "utf8"));
  for (const field of ["size", "maxLevel", "baseHeight", "sources"]) if (meta[field] === undefined) error(f, `"${field}" is missing`);
  if (!meta.demo && !meta.sources?.length) error(f, "name in \"sources\" which sources the landscape was made from");
  if (meta.sources?.length) checkSource(meta.sources, sources, f);
}

function readArea(f = "data/area.json") {
  if (lstatSync(f, { throwIfNoEntry: false })?.isSymbolicLink()) return error(f, "a symlink is not allowed");
  try {
    const text = readFileSync(f, "utf8");
    checkPrivateReference(text, f);
    const area = JSON.parse(text);
    checkKeys(area, f);
    checkFields(area, AREA_FIELDS, "", f);
    if (!Number.isInteger(area.cadastreYear)) error(f, "cadastreYear must be a whole year");
    return area;
  } catch (e) { error(f, `cannot read the file (${e.message.split("\n")[0]})`); }
}

const withId = (places) => Object.entries(places).map(([id, o]) => ({ id, bag: o.bag }));

/**
 * The sources as the viewer reads them: rights in words and `shows.what` as a place where possible.
 * Whether an image is withheld is decided here, on the record as written: the built one has no permission, so its readers go by imageWithheld.
 */
function forViewer(sources, places) {
  return Object.fromEntries(Object.entries(sources).map(([id, b]) => {
    const withheld = Boolean(b.image) && !mayPublishImage(b);
    const sharedUrl = withheld && Object.entries(sources).some(([other, { url }]) => other !== id && url === b.url); // a general page then, not the photo
    return [id, {
      ...b, imageWithheld: withheld || undefined, sharedUrl: sharedUrl || undefined, image: withheld ? undefined : b.image, permission: undefined, rights: LICENSES[b.license]?.text, licenseUrl: LICENSES[b.license]?.url, // a lead may have no license
      shows: b.shows?.map((t) => (t.what ? { ...t, what: resolveId(t.what, places) } : t)),
    }];
  }));
}

/** Not every building has a 3D model, so an unknown number is no error. Without the landscape there is nothing to compare. */
function warnUnknownBuildings(sources) {
  const file = "public/landscape/buildings.json";
  if (!existsSync(file)) return;
  const known = new Set(JSON.parse(readFileSync(file, "utf8")).map((p) => p.id));
  for (const [id, b] of Object.entries(sources)) for (const { what } of b.shows ?? []) if (BAG_NUMBER.test(what) && !known.has(what)) console.warn(`Note, source ${id}: BAG number ${what} is not in ${file}`);
}

const checkOnly = process.argv.includes("--check");
if (existsSync("data")) for (const f of readdirSync("data")) if (f !== ".DS_Store" && !IN_DATA.includes(f)) error(join("data", f), "does not belong here");
if (lstatSync("public", { throwIfNoEntry: false })?.isSymbolicLink()) error("public", "a symlink is not allowed");
checkPublic();
refuseSymlinks("data");
const sources = readFolder("data/sources");
const rawPlaces = readFolder("data/places");
checkSources(sources, withId(rawPlaces));
for (const id of NAMED_BY_VIEWER) if (!sources[id]) error(`data/sources/${id}.yaml`, "is missing, the viewer names this source");
checkImages(sources);
checkWithheldImageLinks(sources);
const area = readArea();
const stories = makeStories(readList("data/stories.yaml"), sources, rawPlaces);
const storyYears = stories.map((m) => m.year);
const places = makePlaces(rawPlaces, sources, { cadastreYear: area?.cadastreYear, storyYears });
checkLandscape(sources);
const subsurface = checkSubsurface(readList("data/subsurface.yaml"), sources);
const wanted = existsSync("data/wanted.yaml") ? readList("data/wanted.yaml") : [];
for (const b of wanted) {
  checkFields(b, WANTED_FIELDS, "", "data/wanted.yaml");
  if (!b.text || typeof b.text !== "string") error("data/wanted.yaml", "every question needs a \"text\"");
}

if (errors.length) {
  console.error(`${errors.length} ${errors.length === 1 ? "error" : "errors"} found:\n`);
  for (const f of [...new Set(errors)]) console.error(`  - ${f}`);
  // old output may not be published after all: it can still name an image of a source that is restricted now
  if (!checkOnly) for (const name of ["data.json", "graph.json", "llms.txt", "wiki"]) rmSync(`public/${name}`, { recursive: true, force: true });
  process.exit(1);
}

warnUnknownBuildings(sources);
const overview = makeOverview(sources);
if (checkOnly) {
  if (!existsSync("SOURCES.md") || readFileSync("SOURCES.md", "utf8") !== overview) {
    console.error("SOURCES.md is out of date. Run: yarn data");
    process.exit(1);
  }
} else {
  mkdirSync("public", { recursive: true });
  writeFileSync("public/data.json", JSON.stringify({ area, sources: forViewer(sources, places), places, stories, subsurface, wanted }));
  writeFileSync("SOURCES.md", overview);
  if (existsSync("raw")) writeFileSync("raw/photos-without-place.md", makeWorkList(sources, places)); // raw/ is not in Git and we do not make it ourselves
}
console.log(`OK: ${Object.keys(sources).length} sources, ${places.length} places, ${stories.length} stories.`);

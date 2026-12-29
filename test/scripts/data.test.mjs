// Guards what the data script refuses and what may leave the private overlay, and the lock on the dev server. All names here are made up.
import { createHash } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import viteConfig from "../../vite.config.js";

const BAG = "9999000000000001";
const LOOSE = "9999000000000002";
const script = join(dirname(fileURLToPath(import.meta.url)), "../..", "scripts", "data.mjs");
const publicFiles = {
  "data/area.json": '{ "cadastreYear": 1832 }',
  "data/stories.yaml": "[]",
  "data/subsurface.yaml": "[]",
  "data/contributors.yaml": "[]",
  "data/sources/open-photo.yaml": `{ title: Open foto, kind: photo, year: 1960, license: CC0-1.0, attribution: Niemand, shows: [{ what: "${BAG}", text: t, certainty: certain }] }`,
  "data/sources/closed-photo.yaml": `{ title: Closed photo, kind: photo, url: "https://example.org/closed", license: unknown, attribution: Niemand, image: shut.jpg }`,
  ...Object.fromEntries(["topotijdreis", "bag", "luchtfoto-pdok"].map((id) => [`data/sources/${id}.yaml`, `{ title: ${id}, kind: dataset, license: CC0-1.0, attribution: Niemand }`])),
  "data/places/test-mill.yaml": `{ name: Proefmolen, kind: building, bag: "${BAG}", claims: [{ about: feature, text: t, source: open-photo, certainty: certain }] }`,
};
const privateFiles = {
  "private/data/sources/attic-photo.yaml": `{ title: Zolderfoto Verzonnen, kind: photo, license: unknown, attribution: Familie Verzinsel, image: zolder.jpg, shows: [{ what: test-mill, text: t, certainty: certain }] }`,
  "private/images/zolder.jpg": "x",
  "private/images/shut.jpg": "x",
  "private/data/notes.yaml": "attic-photo: [Een verzonnen opmerking]",
  "private/data/places/test-mill.yaml": `
claims: [{ about: start, when: 1901, text: Verzonnen geheim, source: attic-photo, certainty: certain }]
residents: [{ name: Fictief Persoon, when: { earliest: 1950 }, source: attic-photo, certainty: possible, status: unknown }]`,
  "private/data/places/attic-house.yaml": `{ name: Zolderpand, kind: building, bag: "${LOOSE}", residents: [{ name: Tweede Verzinsel, when: 1950, source: open-photo, certainty: possible, status: deceased, permission: { from: kleinkind, date: 2027-01-01 } }] }`,
};

function make(files, ...args) {
  const folder = mkdtempSync(join(tmpdir(), "timeline-"));
  const read = (f) => (existsSync(join(folder, f)) ? readFileSync(join(folder, f), "utf8") : null);
  const write = (list) => { for (const [f, content] of Object.entries(list)) { mkdirSync(dirname(join(folder, f)), { recursive: true }); writeFileSync(join(folder, f), content); } };
  const run = (...a) => spawnSync(process.execPath, [script, ...a], { cwd: folder, encoding: "utf8" });
  write(files);
  return { folder, read, write, run, out: run(...args) };
}

test("with the private overlay present, data.json and SOURCES.md are byte-equal", (t) => {
  // lost-photo is withheld too, and has no file in private/images/
  const open = { ...publicFiles, "data/sources/lost-photo.yaml": "{ title: Lost photo, kind: photo, license: unknown, attribution: Niemand, image: lost.jpg, url: \"https://example.org/lost\" }" };
  const without = make(open); const overlaid = make({ ...open, ...privateFiles, "private/data/people/mens-qzx.yaml": "{ name: Mens Qzxveld, source: attic-photo, certainty: possible }" });
  t.after(() => [without, overlaid].forEach((m) => rmSync(m.folder, { recursive: true })));
  assert.equal(without.out.status, 0, without.out.stderr);
  assert.equal(overlaid.out.status, 0, overlaid.out.stderr);
  for (const f of ["public/data.json", "SOURCES.md"]) assert.equal(overlaid.read(f), without.read(f), f);
  // nothing of the overlay or of a withheld image file reaches public output
  for (const f of ["public/data.json", "SOURCES.md"]) assert.doesNotMatch(overlaid.read(f), /attic|zolder|verzinsel|verzonnen|fictief|qzx|9999000000000002|shut\.jpg|lost\.jpg/i, f);
  const closed = JSON.parse(overlaid.read("public/data.json")).sources["closed-photo"];
  assert.deepEqual([closed.imageWithheld, "image" in closed, closed.title, closed.url], [true, false, "Closed photo", "https://example.org/closed"]);
  assert.equal(JSON.parse(overlaid.read("public/data.json")).sources["open-photo"].shows[0].what, "test-mill");
  assert.equal(without.read("private/data.json"), null);

  const combined = JSON.parse(overlaid.read("private/data.json"));
  const mill = combined.places.find((o) => o.id === "test-mill");
  assert.equal(mill.name, "Proefmolen");
  assert.equal(mill.claims.length, 2);
  assert.equal(mill.start.earliest, 1901);
  assert.equal(mill.residents[0].name, "Fictief Persoon");
  assert.equal(combined.places.find((o) => o.id === "attic-house").residents.length, 1);
  assert.deepEqual([mill.private, combined.places.find((o) => o.id === "attic-house").private], [undefined, true]); // only a public place has a wiki page
  assert.equal(combined.sources["attic-photo"].private, true);
  // local use still finds the withheld image, in private/images/; without the file the record is the public one
  assert.deepEqual([combined.sources["closed-photo"].image, combined.sources["closed-photo"].imageWithheld], ["shut.jpg", true]);
  assert.deepEqual(combined.sources["lost-photo"], JSON.parse(overlaid.read("public/data.json")).sources["lost-photo"]);

  // Without the private files no old combined file may stay behind
  rmSync(join(overlaid.folder, "private/data"), { recursive: true });
  assert.equal(overlaid.run().status, 0);
  assert.equal(overlaid.read("private/data.json"), null);
});

test("in private/data.json the private claims come after the public ones, and a private source says it is private", (t) => {
  // The private claim has an earlier year and sorts first by name, so only the order of merging can put it last
  const m = make({ ...publicFiles, ...privateFiles }); t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 0, m.out.stderr);
  const combined = JSON.parse(m.read("private/data.json"));
  assert.deepEqual(combined.places.find((o) => o.id === "test-mill").claims.map((c) => c.source), ["open-photo", "attic-photo"]);
  assert.equal(combined.sources["open-photo"].private, undefined);
});

test("a second story in one year is refused", (t) => {
  const story = "{ year: 1500, title: T, text: t, landscape: sand, source: open-photo }";
  const m = make({ ...publicFiles, "data/stories.yaml": `[${story}, ${story}]` }); t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 1, m.out.stdout);
  assert.match(m.out.stderr, /data\/stories\.yaml: there are two stories in 1500/);
});

test("data/wanted.yaml holds texts only, and may be absent", (t) => {
  for (const [content, status] of [['[{ text: "Een open vraag?" }]', 0], ["[{ name: N }]", 1]]) {
    const m = make({ ...publicFiles, "data/wanted.yaml": content }); t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, status, `${content} ${m.out.stderr}`);
  }
});

test("only the image of a source that may not be published can be missing", (t) => {
  const source = (license) => `{ title: T, kind: photo, license: ${license}, attribution: N, image: gone.jpg, url: "https://example.org/gone" }`;
  for (const [files, status] of [
    [{ "data/sources/gone.yaml": source("unknown") }, 0],
    [{ "data/sources/gone.yaml": source("CC0-1.0") }, 1],
    [{ "data/sources/gone.yaml": source("permission").replace(/}$/, ", permission: { from: x, date: 2027-01-01 } }") }, 1],
    [{ ...privateFiles, "private/data/sources/gone.yaml": source("unknown") }, 1],
    [{ "data/sources/gone.yaml": source("unknown"), "public/images/gone.jpg/x": "x" }, 1],
  ]) {
    const m = make({ ...publicFiles, ...files }); t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, status, `${JSON.stringify(files)} ${m.out.stderr}`);
    if (status) assert.match(m.out.stderr, /gone\.jpg (does not exist|is not a file)/);
  }
});

test("what the script refuses", (t) => {
  const refused = (extra, pattern) => {
    const m = make({ ...publicFiles, "public/data.json": "old", ...extra }); t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 1, m.out.stdout);
    assert.match(m.out.stderr, pattern);
    assert.doesNotMatch(m.out.stderr, /\n\s+at /); // a message, no stack trace
    assert.equal(m.read("public/data.json"), null);
  };
  const place = publicFiles["data/places/test-mill.yaml"];
  refused({ "data/places/test-mill.yaml": place.replace(/}$/, ", residents: [] }") }, /residents/);
  refused({ "data/places/test-mill.yaml": place.replace("text: t", 'text: "zie private/x.jpg"') }, /private\//);
  refused({ [`data/places/${LOOSE}.yaml`]: place }, /16 digits/);
  refused({ "data/area.json": '{ "name": "private/x" }' }, /data\/area\.json: a public file never refers to private\//);
  // a public file never refers to a private one
  refused({ ...privateFiles, "data/places/test-mill.yaml": place.replace("source: open-photo", "source: attic-photo") }, /attic-photo/);
  refused({ "private/data/places/test-mill.yaml": "{ name: Anders }" }, /name/);
  refused({ "private/data/sources/open-photo.yaml": publicFiles["data/sources/open-photo.yaml"] }, /open-photo/);
  const resident = (extra) => ({ ...privateFiles, "private/data/places/attic-house.yaml": privateFiles["private/data/places/attic-house.yaml"].replace("status: deceased", extra) });
  refused(resident("status: moved"), /status/);
  refused(resident("status: living, address: elsewhere"), /address/);

  // A story with a place: the card is the claim with a heading, in the same year
  const village = (extra = "") => ({ "data/places/village.yaml": `{ name: Dorp, kind: area, claims: [{ about: feature, when: "0710-07-29", heading: K, text: t, source: open-photo, certainty: certain${extra} }] }` });
  const with710 = (fields, extra = village()) => ({ ...extra, "data/stories.yaml": `[{ year: 710, title: T, landscape: fields, source: open-photo, ${fields} }]` });
  const withVillage = make({ ...publicFiles, ...with710("place: village", village(", quote: c, translation: v")) }); t.after(() => rmSync(withVillage.folder, { recursive: true }));
  assert.equal(withVillage.out.status, 0, withVillage.out.stderr);
  refused(with710("place: village, text: t"), /"text" is not possible for a story with "place"/);
  refused(with710("place: elsewhere"), /place "elsewhere"/);
  refused(with710("place: test-mill"), /place "test-mill"/); // no heading
  refused({ ...with710("place: village"), "data/places/village.yaml": village()["data/places/village.yaml"].replace("0710", "0711") }, /place "village"/);
  refused({ ...with710("place: village"), "data/places/village.yaml": village()["data/places/village.yaml"].replace("kind: area", "kind: area, mapOnly: true") }, /place "village" has "mapOnly"/);
  refused(village(", quote: c"), /"quote" and "translation"/);
  refused(village(", translation: v"), /"quote" and "translation"/);
  refused(village(", quote: 1, translation: v"), /"quote" and "translation"/);

  // Only known fields, otherwise a misspelled "residents" leaks out
  const mill = (from, to) => ({ "data/places/test-mill.yaml": place.replace(from, to) });
  refused(mill(/}$/, ", resident: [] }"), /unknown field "resident"/);
  refused(mill(/}$/, ", Residents: [] }"), /unknown field "Residents"/);
  refused(mill("text: t", "text: t, residents: []"), /claims: unknown field "residents"/);
  refused(mill(/}$/, ", location: { residents: [] } }"), /location: unknown field "residents"/);
  refused({ "private/data/places/new.yaml": "{ name: N, kind: building, residnet: x, claims: [{ about: feature, text: t, source: open-photo, certainty: certain }] }" }, /residnet/);

  refused(mill(`"${BAG}"`, "1111000000000001"), /in quotes/);
  refused({ "private/data/places/second.yaml": `{ name: Tweede, kind: building, bag: "${BAG}", claims: [{ about: feature, text: t, source: open-photo, certainty: certain }] }` }, /already has a public place/);
  refused(mill(/}$/, ', location: { margin: "5" } }'), /margin/);
  refused(mill("text: t", "text: t, location: { description: x, rd: [1, 2], margin: 5 }"), /location: rd must be/);
  refused(mill("about: feature", "about: construction"), /with "about: construction", "short" is missing\. Fill in the text that goes on the card/);
  for (const years of ["1973", "{ from: 1973.5 }", "{ since: 1973 }", "{ from: 1973, to: 1972 }"]) refused(mill(/}$/, `, shape: { parts: { door: { text: t, source: open-photo, certainty: certain, years: ${years} } } } }`), /"years" is/);

  // Faces from the register and an anchor of its own: only for a model on a building from the BAG
  const part = "{ text: t, source: open-photo, certainty: certain }";
  const posts = `model: gate-posts, bearing: 0, opening: 3, post: 0.5, height: 2, plate: [0.7, 0.1], pyramid: 0.3, parts: { posts: ${part}, capping: ${part} }`;
  const shape = (extra, model = posts) => mill(/}$/, `, shape: { ${[model, extra].filter(Boolean).join(", ")} } }`);
  const noBag = (extra) => mill(`bag: "${BAG}"`, `location: { rd: [145000, 375000], margin: 1 }, shape: { ${posts}, ${extra} }`);
  const outline = "[[145000, 375000], [145010, 375000], [145010, 375010]]";
  const register = `register: { from: 2022, without: [${outline}] }`;
  const anchor = "anchor: [145000, 375000]";
  const good = make({ ...publicFiles, ...shape(`${register}, ${anchor}`) }); t.after(() => rmSync(good.folder, { recursive: true }));
  assert.equal(good.out.status, 0, good.out.stderr);
  for (const extra of [noBag(register), noBag(anchor), shape(register, ""), shape(anchor, "")]) refused(extra, /only possible for a building with bag and shape\.model/);
  for (const block of ["2022", `{ without: [${outline}] }`, `{ from: 2022.5, without: [${outline}] }`, "{ from: 2022 }", `{ from: 2022, without: ${outline} }`, "{ from: 2022, without: [[[145000, 375000], [145010, 375000]]] }", "{ from: 2022, without: [[[1, 2], [145010, 375000], [145010, 375010]]] }", `{ from: 2022, without: [${outline}], to: 2030 }`]) refused(shape(`register: ${block}`), /shape\.register is \{ from, without \}/);
  refused(shape("anchor: [1, 2]"), /shape\.anchor is a point/);

  // An estimated year of a photo: only for a photo without a year, with whole years in order and a reason
  const estimate = (block, kind = "photo", year = "") => ({ "data/sources/open-photo.yaml": publicFiles["data/sources/open-photo.yaml"].replace("kind: photo", `kind: ${kind}`).replace("year: 1960", `${year}yearEstimate: ${block}`) });
  const fine = "{ year: 1925, earliest: 1910, latest: 1940, text: w }";
  const m = make({ ...publicFiles, ...estimate(fine) }); t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 0, m.out.stderr);
  refused(estimate(fine, "newspaper"), /only possible for a photo/);
  refused(estimate(fine, "photo", "year: 1925, "), /together with "year"/);
  for (const block of ["1925", fine.replace("1925", "1925.5"), fine.replace("1910", '"1910-01-01"'), fine.replace("1925", "1909"), fine.replace("1940", "1924"), fine.replace(", text: w", ""), fine.replace("text: w", "text: w, circa: true")]) refused(estimate(block), /yearEstimate/);

  const attic = (content) => ({ ...privateFiles, "private/data/places/test-mill.yaml": content });
  for (const content of ["residents: [null]", "claims: [null]", "residents: { name: N }", "claims: { about: start, text: t, source: open-photo, certainty: certain }"]) {
    refused(attic(content), /private\/data\/places\/test-mill\.yaml: "(residents|claims)" must be a list/);
  }

  for (const image of ["../x.jpg", "folder/x.jpg", ".x.jpg"]) {
    refused({ "private/data/sources/loose.yaml": `{ title: T, kind: photo, license: unknown, attribution: N, image: ${image} }`, [join("private/images", image)]: "x" }, /file name/);
  }

  // Nothing unknown in the folders that are read or published
  for (const f of ["data/places/old.yml", "data/sources/folder/x.yaml", "data/residents.yaml", "private/data/places/x.yaml.bak"]) refused({ [f]: "x" }, /does not belong here/);
  for (const f of ["public/private.json", "public/.env", "public/landscape/.secret", "public/landscape/photo.jpg", "public/landscape/2/photo.webp", "public/subsurface/scan.PNG"]) refused({ [f]: "x" }, /public\//);
});

const HASH_X = createHash("sha1").update("x").digest("hex"); // that is how the check knows the thumbnail belongs to the image 'x'

test("a public image needs a source that may be published", (t) => {
  const withSource = (source) => {
    const m = make({ ...publicFiles, "public/images/loose.jpg": "x", "public/images/thumbnails/loose.jpg": HASH_X, ...source });
    t.after(() => rmSync(m.folder, { recursive: true }));
    return m.out;
  };
  const restricted = withSource({ "data/sources/loose.yaml": "{ title: T, kind: photo, license: copyright, attribution: N, image: loose.jpg }" });
  assert.equal(restricted.status, 1, restricted.stdout);
  for (const f of ["public/images/loose.jpg", "public/images/thumbnails/loose.jpg"]) assert.match(restricted.stderr, new RegExp(`${f}: image of a source that may not be published`));
  // one open source does not clear a file that a restricted source names too
  const shared = withSource({ "data/sources/loose.yaml": "{ title: T, kind: photo, license: CC0-1.0, attribution: N, image: loose.jpg }", "data/sources/other.yaml": "{ title: T, kind: photo, license: copyright, attribution: N, image: loose.jpg }" });
  assert.match(shared.stderr, /images\/loose\.jpg: image of a source that may not be published/);
  const nested = withSource({ "data/sources/loose.yaml": "{ title: T, kind: photo, license: CC0-1.0, attribution: N, image: loose.jpg }", "public/images/thumbnails/thumbnails/stray.jpg": "x" });
  assert.equal(nested.status, 1, nested.stdout);
  assert.match(nested.stderr, /thumbnails\/thumbnails: there is no image left/);
  const noThumbnail = make({ ...publicFiles, "data/sources/loose.yaml": "{ title: T, kind: photo, license: CC0-1.0, attribution: N, image: loose.jpg }", "public/images/loose.jpg": "x" });
  t.after(() => rmSync(noThumbnail.folder, { recursive: true }));
  assert.match(noThumbnail.out.stderr, /thumbnails\/loose\.jpg: the thumbnail is missing/);
  const cropped = withSource({ "data/sources/loose.yaml": "{ title: T, kind: photo, license: CC0-1.0, attribution: N, image: loose.jpg }", "public/images/loose.jpg": "y" });
  assert.match(cropped.stderr, /thumbnails\/loose\.jpg: the image changed/);
  const loose = withSource({});
  assert.equal(loose.status, 1, loose.stdout);
  assert.match(loose.stderr, /belongs to no source/);
});

test("no unknown key and no block where text belongs, in any public file", (t) => {
  const place = publicFiles["data/places/test-mill.yaml"];
  const P = "data/places/test-mill.yaml"; const S = "data/sources/open-photo.yaml";
  const mill = (from, to) => [P, place.replace(from, to)];
  const extra = (more) => mill(/}$/, `, ${more} }`);
  const photo = (from, to) => [S, publicFiles[S].replace(from, to)];
  const story = (more) => ["data/stories.yaml", `[{ year: 1500, title: T, text: t, landscape: sand, source: open-photo${more} }]`];
  const layer = (more) => ["data/subsurface.yaml", `[{ code: C, name: N, text: v, officialName: O, age: H, source: open-photo${more} }]`];
  const part = (name, more) => extra(`shape: { parts: { ${name}: { text: t, source: open-photo, certainty: certain${more} } } }`);
  const BLOCK = "{ name: Verzinsel }";
  const cases = [
    extra("shape: { secret: x }"), part("body", ", secret: x"), part("secret", ""), part("body", ", hip: { secret: x }"),
    mill("text: t", "text: t, when: { earliest: 1900, secret: x }"),
    story(", secret: x"), layer(", secret: x"), layer(`, years: ${BLOCK}`),
    ["data/contributors.yaml", "[{ name: N, secret: x }]"],
    ["data/area.json", '{ "secret": "x" }'], ["data/area.json", '{ "name": { "secret": "x" } }'],
    photo("text: t", "text: t, secret: x"),
    mill("text: t", `text: ${BLOCK}`), extra(`wanted: ${BLOCK}`), extra("wanted: [{ name: Verzinsel }]"), mill("name: Proefmolen", `name: ${BLOCK}`),
    photo("year: 1960", `year: 1960, creator: ${BLOCK}`), photo("year: 1960", `year: 1960, note: ${BLOCK}`), photo("year: 1960", "year: { earliest: 1960, name: Verzinsel }"),
    [story("")[0], story("")[1].replace("year: 1500", `year: ${BLOCK}`)], ["data/area.json", '{ "name": [{ "name": "Verzinsel" }] }'],
  ];
  for (const [file, content] of cases) {
    const m = make({ ...publicFiles, [file]: content }); t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 1, `${file}: ${content}`);
    assert.match(m.out.stderr, new RegExp(`${file}: .*(unknown field "secret"|must be text|"(when|year)" must be)`), content);
    assert.equal(m.read("public/data.json"), null);
  }
  const m = make({ ...publicFiles, [S]: publicFiles[S].replace("year: 1960", "year: { earliest: 1960, latest: 1962 }") }); t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 0, m.out.stderr);
});

test("an empty block or a folder as image gives a message, no stack trace", (t) => {
  const place = publicFiles["data/places/test-mill.yaml"];
  for (const [extra, pattern] of [
    [{ "data/stories.yaml": "[null]" }, /stories\.yaml: .*list of blocks/],
    [{ "data/subsurface.yaml": "[null]" }, /subsurface\.yaml: .*list of blocks/],
    [{ "data/contributors.yaml": "[null]" }, /contributors\.yaml: .*list of blocks/],
    [{ "data/places/test-mill.yaml": place.replace(/}$/, ", shape: { parts: { body: } } }") }, /test-mill\.yaml: shape\.parts\.body/],
    [{ ...privateFiles, "private/images/zolder.jpg/x": "x", "private/images/zolder.jpg": undefined }, /zolder\.jpg is not a file/],
  ]) {
    const files = Object.fromEntries(Object.entries({ ...publicFiles, "public/data.json": "old", ...extra }).filter(([, v]) => v !== undefined));
    const m = make(files); t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 1, m.out.stdout);
    assert.match(m.out.stderr, pattern);
    assert.doesNotMatch(m.out.stderr, /\n\s+at /);
    assert.equal(m.read("public/data.json"), null);
  }
});

test("a symlink in data/ is not allowed, not as file and not as folder", (t) => {
  for (const link of ["data/places/link.yaml", "data/sources", "data"]) {
    const m = make(publicFiles); t.after(() => rmSync(m.folder, { recursive: true }));
    const target = link.endsWith(".yaml") ? "data/places/test-mill.yaml" : link;
    if (target === link) renameSync(join(m.folder, link), join(m.folder, "elsewhere"));
    symlinkSync(join(m.folder, target === link ? "elsewhere" : target), join(m.folder, link));
    const out = m.run();
    assert.equal(out.status, 1, link);
    assert.match(out.stderr, new RegExp(`${link}: a symlink`));
  }
});

test("in public/ only the files that the generators make are allowed, and no symlink", (t) => {
  const good = [".DS_Store", "images/.DS_Store", "landscape/.DS_Store", "landscape/addresses.json", "landscape/demolished.json", "landscape/meta.json", "landscape/smooth.bin",
    "landscape/2/3/4.json", "landscape/2/3/4.webp", "landscape/2/3/4.height", "subsurface/columns.bin", "subsurface/layers.bin"];
  const m = make({ ...publicFiles, "data/places/.DS_Store": "x", ...Object.fromEntries(good.map((f) => [`public/${f}`, f.endsWith("meta.json") ? '{ "size": 1, "maxLevel": 0, "baseHeight": 0, "sources": ["open-photo"] }' : "[]"])) });
  t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 0, m.out.stderr);

  const wrong = ["landscape/a.pdf", "landscape/a.heif", "landscape/2/a.mp4", "landscape/a.zip", "subsurface/a.txt", "landscape/without", "landscape/2/3/x.json", "subsurface/2/3/4.json", "landscape/2/3/4.bin",
    "wiki/plekken/x/photo.jpg", "wiki/note.html", "landscape/residents.json", "subsurface/names.json", "subsurface/smooth.bin"];
  const refused = make({ ...publicFiles, ...Object.fromEntries([...wrong, "images/.DS_Store/x", "subsurface/.DS_Store/x"].map((f) => [`public/${f}`, "x"])) });
  t.after(() => rmSync(refused.folder, { recursive: true }));
  for (const f of wrong) assert.match(refused.out.stderr, new RegExp(`public/${f}: does not belong here`), f);
  for (const f of ["images", "subsurface"]) assert.match(refused.out.stderr, new RegExp(`public/${f}/\\.DS_Store: a hidden file is not allowed`), f);

  symlinkSync(join(m.folder, "data"), join(m.folder, "public/landscape/2/link"));
  assert.match(m.run().stderr, /public\/landscape\/2\/link: .*symlink/);
});

const GENERATED = ["public/data.json", "public/graph.json", "public/llms.txt", "public/wiki/index.html"];

test("on an error all that the build made disappears, except when only checking", (t) => {
  const m = make({ ...publicFiles, ...Object.fromEntries(GENERATED.map((f) => [f, "old"])), "data/places/test-mill.yaml": "{ name: Broken }" }, "--check");
  t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 1, m.out.stdout);
  for (const f of GENERATED) assert.equal(m.read(f), "old", f);
  assert.equal(m.run().status, 1);
  for (const f of [...GENERATED, "public/wiki"]) assert.equal(existsSync(join(m.folder, f)), false, f);
});

test("SOURCES.md lists the sources by title, as the wiki does, map data first", (t) => {
  const source = (title, kind) => `{ title: ${title}, kind: ${kind}, license: CC0-1.0, attribution: Niemand }`;
  const m = make({ ...publicFiles, "data/sources/a-book.yaml": source("Zulu", "book"), "data/sources/b-book.yaml": source("Alfa", "book"), "data/sources/c-map-data.yaml": source("Yankee", "dataset") });
  t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 0, m.out.stderr);
  assert.deepEqual([...m.read("SOURCES.md").matchAll(/^\|.*`([a-z-]+)` \|$/gm)].map(([, id]) => id), ["bag", "luchtfoto-pdok", "topotijdreis", "c-map-data", "b-book", "closed-photo", "open-photo", "a-book"]);
});

test("the dev server does not start on the network, preview may", () => {
  const plugin = viteConfig.plugins[0];
  assert.equal(plugin.apply({}, { command: "serve", isPreview: true }), false);
  assert.equal(plugin.apply({}, { command: "build" }), false);
  assert.equal(plugin.apply({}, { command: "serve", isPreview: false }), true);
  for (const host of [undefined, false, "localhost", "127.0.0.1", "::1"]) plugin.configResolved({ server: { host } });
  for (const host of [true, "0.0.0.0", "::", "192.168.1.10"]) assert.throws(() => plugin.configResolved({ server: { host } }), /vite preview --host/);
  assert.throws(() => plugin.configResolved({ server: { middlewareMode: true } }), /vite preview --host/);
});

test("permission only at the top of a source, and every file only its own fields", (t) => {
  const place = publicFiles["data/places/test-mill.yaml"];
  const S = "data/sources/open-photo.yaml"; const P = "data/places/test-mill.yaml";
  const story = (extra) => `[{ year: 1500, title: T, text: t, landscape: sand, source: open-photo${extra} }]`;
  const layer = "[{ code: C, name: N, text: v, officialName: O, age: H, source: open-photo, permission: x }]";
  for (const [file, content, field = "permission"] of [
    ["data/stories.yaml", story(", permission: x")],
    ["data/subsurface.yaml", layer],
    ["data/contributors.yaml", "[{ name: N, permission: x }]"],
    ["data/area.json", '{ "permission": "x" }'],
    [P, place.replace(/}$/, ", shape: { permission: x } }")],
    [S, publicFiles[S].replace("text: t", "text: t, permission: x")],
    ["data/stories.yaml", story(", creator: x"), "creator"],
    ["data/contributors.yaml", "[{ name: N, creator: x }]", "creator"],
    ["data/area.json", '{ "creator": "x" }', "creator"],
  ]) {
    const m = make({ ...publicFiles, [file]: content }); t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 1, `${file}: ${content}`);
    assert.match(m.out.stderr, new RegExp(`${file}: .*unknown field "${field}"`), content);
  }
});

test("when and year: only a year, date or { earliest, latest } with numbers", (t) => {
  const S = "data/sources/open-photo.yaml"; const P = "data/places/test-mill.yaml";
  const year = (w) => [S, publicFiles[S].replace("kind: photo", "kind: website").replace(/, shows: .* }$/, " }").replace("year: 1960", `year: ${w}`)];
  const when = (w) => [P, publicFiles[P].replace("text: t", `text: t, when: ${w}`)];
  const wrong = ["Verzinsel", '"1960"', "{}", "[1960]", "{ earliest: 1900, latest: Verzinsel }", "{ earliest: Verzinsel, latest: 1900 }", "{ earliest: 1900, name: x }"];
  for (const [file, content] of [...wrong.map(year), ...wrong.map(when), [P, publicFiles[P].replace(/}$/, ", shape: { when: Verzinsel } }")]]) {
    const m = make({ ...publicFiles, [file]: content }); t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 1, `${file}: ${content}`);
    assert.match(m.out.stderr, new RegExp(`${file}: .*"(when|year)" must be`), content);
  }
  for (const [file, content] of ["1960", "1960-07-01", "{ earliest: 1900 }", "{ earliest: 1900, latest: 1910 }"].flatMap((w) => [year(w), when(w)])) {
    const m = make({ ...publicFiles, [file]: content }); t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 0, `${content} ${m.out.stderr}`);
  }
});

test("cadastreYear is a required number and accessed a date", (t) => {
  const S = "data/sources/open-photo.yaml";
  for (const [file, content, field] of [["data/area.json", '{ "cadastreYear": "Verzinsel" }', "cadastreYear"], ["data/area.json", "{}", "cadastreYear"], [S, publicFiles[S].replace(/}$/, ", accessed: Verzinsel }"), "accessed"]]) {
    const m = make({ ...publicFiles, [file]: content }); t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 1, content);
    assert.match(m.out.stderr, new RegExp(`${file}: ${field} must be`));
  }
});

test("area.json: no symlink, and broken JSON gives a message and removes old data", (t) => {
  for (const [content, pattern] of [["{ broken", /data\/area\.json: cannot read the file/], ["null", /data\/area\.json: /], [null, /data\/area\.json: a symlink/]]) {
    const m = make({ ...publicFiles, "public/data.json": "old", "elsewhere.json": "{}" }); t.after(() => rmSync(m.folder, { recursive: true }));
    rmSync(join(m.folder, "data/area.json"));
    if (content === null) symlinkSync("../elsewhere.json", join(m.folder, "data/area.json")); else m.write({ "data/area.json": content });
    m.write({ "public/data.json": "old" });
    const out = m.run();
    assert.equal(out.status, 1, out.stdout);
    assert.match(out.stderr, pattern);
    assert.doesNotMatch(out.stderr, /\n\s+at /);
    assert.equal(m.read("public/data.json"), null);
  }
});

// ---- People and families, only in the private overlay. All names are made up ----
const person = (name, extra = "") => `{ name: ${name}, source: attic-photo, certainty: possible${extra} }`;
const pf = (id) => `private/data/people/${id}.yaml`;
const lives = (id, when) => `{ person: ${id}, when: ${when}, source: attic-photo, certainty: possible }`;
const family = {
  ...privateFiles,
  [pf("opa-qzx")]: person("Opa Qzxveld", ", born: 1870, died: 1940"),
  [pf("oma-qzx")]: person("Oma Qzxveld", ", born: { latest: 1875 }"),
  [pf("jan-qzx")]: person("Jan Qzxveld", ", born: 1901-05-05, parents: [opa-qzx, oma-qzx], status: living, permission: { from: Qzxzelf, date: 2027-01-01 }, note: Qzxnotitie, alsoKnownAs: [Qzxbijnaam]"),
  [pf("zus-qzx")]: person("Zus Qzxveld", ", parents: [{ person: oma-qzx, kind: foster, source: attic-photo, certainty: possible }]"),
  [pf("jan-qzx-2")]: person("Jan Qzxveld"), // same name, stays another human
  [pf("vrouw-qzx")]: person("Vrouw Qzxveld", ", partners: [{ person: jan-qzx, when: 1925-06-01 }]"),
  "private/data/places/attic-house.yaml": `{ name: Zolderpand, kind: building, bag: "${LOOSE}", residents: [${lives("jan-qzx", "{ earliest: 1930, latest: 1955 }")}] }`,
};

test("people go only to private/data.json, with the status from the person file", (t) => {
  const without = make(publicFiles); const overlaid = make({ ...publicFiles, ...family });
  t.after(() => [without, overlaid].forEach((m) => rmSync(m.folder, { recursive: true })));
  assert.equal(overlaid.out.status, 0, overlaid.out.stderr);
  for (const f of ["public/data.json", "SOURCES.md"]) {
    assert.equal(overlaid.read(f), without.read(f), f);
    assert.doesNotMatch(overlaid.read(f), /qzx|person|people|residents|born|died|parents|partners|permission|alsoKnownAs|adoption|foster|\bstep\b|1925-06-01/i, f);
  }
  const combined = JSON.parse(overlaid.read("private/data.json"));
  const of = (id) => combined.people.find((p) => p.id === id);
  assert.equal(combined.people.length, 6);
  assert.equal(of("opa-qzx").status, "deceased");
  assert.equal(of("oma-qzx").status, "unknown");
  assert.equal(of("jan-qzx").status, "living");
  assert.equal(of("jan-qzx").born, 1901);
  assert.equal(of("jan-qzx").bornDate, "1901-05-05");
  assert.deepEqual(of("jan-qzx").alsoKnownAs, ["Qzxbijnaam"]);
  assert.deepEqual(of("vrouw-qzx").partners, [{ person: "jan-qzx", when: 1925, date: "1925-06-01" }]);
  const resident = combined.places.find((o) => o.id === "attic-house").residents[0];
  assert.equal(resident.status, "living");
  assert.equal(resident.permission.from, "Qzxzelf");

  // Only people is a private overlay too
  const loose = make({ ...publicFiles, [pf("los-qzx")]: "{ name: Los Qzxveld, source: open-photo, certainty: possible }" });
  t.after(() => rmSync(loose.folder, { recursive: true }));
  assert.equal(JSON.parse(loose.read("private/data.json")).people.length, 1, loose.out.stderr);
});

test("what the script refuses about people and residents", (t) => {
  const refused = (extra, pattern) => {
    const m = make({ ...publicFiles, ...family, ...extra }); t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 1, `${JSON.stringify(extra)} ${m.out.stdout}`);
    assert.match(m.out.stderr, pattern);
    assert.doesNotMatch(m.out.stderr, /\n\s+at /);
  };
  const one = (extra, pattern) => refused({ [pf("new-qzx")]: person("N", extra) }, pattern);
  one(", address: elsewhere", /new-qzx\.yaml: unknown field "address"/);
  refused({ [pf("new-qzx")]: "{ born: 1900 }" }, /"name" is missing[\s\S]*certainty[\s\S]*source/);
  one(", born: earlier", /"born" must be/);
  one(", died: { earliest: 1950, name: x }", /"died" must be/);
  one(", status: moved", /status/);
  one(", status: living, died: 1950", /living/);
  one(", permission: { from: x }", /permission/);
  one(", parents: opa-qzx", /"parents" must be a list/);
  one(", parents: [no-such]", /no-such/);
  one(", partners: [no-such]", /no-such/);
  one(", partners: [new-qzx]", /own partner/);
  const jan = (partner) => ({ [pf("jan-qzx")]: person("Jan Qzxveld", `, partners: [${partner}]`) });
  refused(jan("{ person: vrouw-qzx, when: 1930 }"), /details about "[a-z]+-qzx" are also in the other file/);
  for (const partner of ["vrouw-qzx", "{ person: vrouw-qzx }"]) {
    const m = make({ ...publicFiles, ...family, ...jan(partner) }); t.after(() => rmSync(m.folder, { recursive: true }));
    assert.equal(m.out.status, 0, m.out.stderr);
  }
  one(", parents: [new-qzx]", /own parent or ancestor/);
  refused({ [pf("opa-qzx")]: person("Opa", ", parents: [jan-qzx]") }, /own parent or ancestor/);
  one(", born: 1860, parents: [opa-qzx]", /after the child/);
  one(", born: { latest: 1869 }, parents: [opa-qzx]", /after the child/);
  one(", born: 1860, parents: [{ person: opa-qzx }]", /after the child/);
  one(", born: 1869-05-05, parents: [opa-qzx]", /after the child/);
  one(", parents: [{ person: new-qzx }]", /own parent or ancestor/);
  one(", partners: [{ person: new-qzx }]", /own partner/);
  refused({ [pf("77")]: person("N"), [pf("new-qzx")]: person("N", ", parents: [77]") }, /parents: person 77 /);
  one(", parents: [[opa-qzx]]", /parents: person/);
  one(", partners: [{ person: [opa-qzx] }]", /partners: person/);
  one(", partners: [null]", /partners: person/);
  one(", parents: [opa-qzx, { person: opa-qzx }]", /parents: "opa-qzx" is listed twice/);
  one(", partners: [opa-qzx, opa-qzx]", /partners: "opa-qzx" is listed twice/);
  one(", parents: [{ person: opa-qzx, address: x }]", /parents: unknown field "address"/);
  one(", parents: [{ person: opa-qzx, kind: half }]", /kind/);
  one(", partners: [{ person: opa-qzx, kind: step }]", /kind/);
  one(", parents: [{ person: opa-qzx, when: 1900 }]", /when/);
  one(", partners: [{ person: opa-qzx, when: someday }]", /"when" must be/);
  one(", partners: [{ person: opa-qzx, certainty: sure }]", /certainty/);
  one(", partners: [{ person: opa-qzx, source: gone }]", /source "gone"/);
  one(", born: 1901, died: 1900", /born after dying/);
  one(", born: 1942, parents: [opa-qzx]", /had died before the birth/);
  refused({ [pf("new-qzx")]: "{ name: { first: N }, source: attic-photo, certainty: possible }" }, /"name" must be text/);
  one(", note: [a]", /"note" must be text/);
  one(", alsoKnownAs: N", /"alsoKnownAs" must be a list/);
  one(", alsoKnownAs: [{ name: N }]", /"alsoKnownAs" must be a list/);
  refused({ [pf("new-qzx")]: "# still empty\n" }, /new-qzx\.yaml: the file is empty/);
  refused({ "people/x.yaml": "x" }, /people: belongs in private/);
  const house = (resident) => ({ "private/data/places/attic-house.yaml": `{ name: Zolderpand, kind: building, bag: "${LOOSE}", residents: [{ when: 1950, source: attic-photo, certainty: possible, ${resident} }] }` });
  refused(house("person: no-such"), /no-such/);
  refused(house("name: { first: N }, status: unknown"), /"name" must be text/);
  const stood = (when) => ({ "private/data/places/attic-house.yaml": `{ name: Zolderpand, kind: building, bag: "${LOOSE}", residents: [${lives("opa-qzx", when)}] }` });
  refused(stood("{ latest: 1869 }"), /outside the life/);
  refused(stood("1941"), /outside the life/);
  refused(house("person: jan-qzx, name: N"), /exactly one of "person" and "name"/);
  refused(house("status: unknown"), /exactly one of "person" and "name"/);
  refused(house("person: jan-qzx, status: deceased"), /from the person file/);
  refused(house("person: jan-qzx, permission: { from: x, date: 2027-01-01 }"), /from the person file/);
  refused({ "data/people/x.yaml": person("N") }, /data\/people: does not belong here/);
  refused({ "data/places/test-mill.yaml": publicFiles["data/places/test-mill.yaml"].replace("text: t", "text: t, person: jan-qzx") }, /unknown field "person"/);
  refused({ "public/people/x.yaml": "x" }, /public\/people/);
});

test("uncertain years, another kind of parent and a resident without years are allowed", (t) => {
  const m = make({
    ...publicFiles, ...family,
    [pf("a-qzx")]: person("A", ", born: { earliest: 1900 }, died: { latest: 1900 }"),
    [pf("b-qzx")]: person("B", ", born: 1941, parents: [opa-qzx]"), // a year after the death of the father is just possible
    [pf("c-qzx")]: person("C", ", born: 1860, parents: [{ person: opa-qzx, kind: adoption }]"),
    [pf("d-qzx")]: person("D", ", born: 1960, parents: [{ person: opa-qzx, kind: step }]"),
    "private/data/places/attic-house.yaml": `{ name: Zolderpand, kind: building, bag: "${LOOSE}", residents: [${lives("opa-qzx", "{ earliest: 1860, latest: 1870 }")}, ${lives("opa-qzx", "{ earliest: 1940 }")}, { person: opa-qzx, source: attic-photo, certainty: possible }] }`,
  });
  t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 0, m.out.stderr);
});

test("the year of a source may have a month, but no thirteenth", (t) => {
  const source = (year) => ({ ...publicFiles, "data/sources/month.yaml": `{ title: Verzonnen, kind: photo, year: "${year}", license: CC0-1.0, attribution: Niemand }` });
  const good = make(source("1970-06")); const bad = make(source("1970-13"));
  t.after(() => [good, bad].forEach((m) => rmSync(m.folder, { recursive: true })));
  assert.equal(good.out.status, 0, good.out.stderr);
  assert.equal(bad.out.status, 1);
  assert.match(bad.out.stderr, /month\.yaml: "year" must be .*a year and month \(1970-06\)/);
});

test("related is a list of other places, and public never points to private", (t) => {
  const P = "data/places/test-mill.yaml";
  const withList = (list) => publicFiles[P].replace(/}$/, `, related: ${list} }`);
  const fresh = (extra) => `{ name: N, kind: building, ${extra}claims: [{ about: feature, text: t, source: open-photo, certainty: certain }] }`;
  const run = (files) => { const m = make({ ...publicFiles, ...files }); t.after(() => rmSync(m.folder, { recursive: true })); return m; };
  const stop = { "data/places/stop.yaml": fresh("") };

  const good = run({ ...stop, [P]: withList("[stop]"), "private/data/places/barn.yaml": fresh("related: [test-mill], ") });
  assert.equal(good.out.status, 0, good.out.stderr);
  assert.deepEqual(JSON.parse(good.read("public/data.json")).places.find((o) => o.id === "test-mill").related, ["stop"]);

  for (const files of [
    { [P]: withList("stop") }, { [P]: withList("[no-such]") }, { [P]: withList("[test-mill]") }, { [P]: withList("[stop, stop]") },
    { [P]: withList("[barn]"), "private/data/places/barn.yaml": fresh("") },
  ]) {
    const m = run({ ...stop, ...files });
    assert.equal(m.out.status, 1, m.out.stdout);
    assert.match(m.out.stderr, /data\/places\/test-mill\.yaml: related/);
  }
});

test("partOf and photo of a place", (t) => {
  const P = "data/places/test-mill.yaml";
  const fresh = (extra) => `{ name: N, kind: building, ${extra}claims: [{ about: feature, text: t, source: open-photo, certainty: certain }] }`;
  const withFields = (fields) => publicFiles[P].replace(/}$/, `, ${fields} }`);
  const run = (files) => { const m = make({ ...publicFiles, ...files }); t.after(() => rmSync(m.folder, { recursive: true })); return m; };
  const onMap = "location: { rd: [145000, 375000] }, ";
  const part = (target) => fresh(`partOf: ${target}, ${onMap}`);
  const base = {
    "data/sources/image-photo.yaml": "{ title: Beeld, kind: photo, license: CC0-1.0, attribution: Niemand, image: b.jpg }",
    "public/images/b.jpg": "x",
    "public/images/thumbnails/b.jpg": HASH_X,
    "data/places/dot.yaml": fresh(onMap),
    "data/places/nowhere.yaml": fresh(""),
    "data/places/porch.yaml": part("test-mill"),
  };

  const good = run({ ...base, [P]: withFields("photo: image-photo"), "data/places/fence.yaml": part("dot") });
  assert.equal(good.out.status, 0, good.out.stderr);
  const out = JSON.parse(good.read("public/data.json")).places;
  assert.equal(out.find((o) => o.id === "porch").partOf, "test-mill");
  assert.equal(out.find((o) => o.id === "test-mill").photo, "image-photo");

  const errorLines = (files) => {
    const m = run({ ...base, ...files });
    assert.equal(m.out.status, 1, m.out.stdout);
    return m.out.stderr.split("\n").filter((r) => r.startsWith("  - "));
  };
  const hidden = { "private/data/places/barn.yaml": fresh(onMap) };
  for (const [target, extra] of [["no-such"], ["door"], ["porch"], ["nowhere"], ["barn", hidden]]) {
    const r = errorLines({ "data/places/door.yaml": part(target), ...extra });
    assert.deepEqual(r, [`  - data/places/door.yaml: partOf: "${target}" must be the id of another place on the map, and that place may not have a partOf itself`]);
  }
  assert.deepEqual(errorLines({ "data/places/door.yaml": fresh("partOf: test-mill, ") }), ["  - data/places/door.yaml: partOf is only possible for a place that is on the map itself: fill in bag or location.rd"]);
  for (const photo of ["no-such", "open-photo"]) {
    assert.deepEqual(errorLines({ [P]: withFields(`photo: ${photo}`) }), [`  - ${P}: photo "${photo}" is not a source with an image`]);
  }
});

// ---- Leads, camera evidence, measured values, sourced dimensions and open questions ----
const PLACE = "data/places/test-mill.yaml";
const PHOTO = "data/sources/open-photo.yaml";
const LEAD = { "data/sources/unread-book.yaml": "{ title: Ongelezen, status: lead, mentionedIn: Literatuurlijst }" };
const addTo = (file, fields) => ({ [file]: publicFiles[file].replace(/}$/, `, ${fields} }`) });
const build = (t, files) => { const m = make({ ...publicFiles, ...files }); t.after(() => rmSync(m.folder, { recursive: true })); return m; };
const accepts = (t, files) => { const m = build(t, files); assert.equal(m.out.status, 0, `${JSON.stringify(files)} ${m.out.stderr}`); return m; };
const refuses = (t, files, pattern) => {
  const { out } = build(t, files);
  assert.equal(out.status, 1, `${JSON.stringify(files)} ${out.stdout}`);
  assert.match(out.stderr, pattern, JSON.stringify(files));
  assert.doesNotMatch(out.stderr, /\n\s+at /);
};

test("a claim may not cite a lead", (t) => {
  const block = (source) => `text: t, source: ${source}, certainty: certain`;
  const uses = {
    claim: [(source) => ({ [PLACE]: publicFiles[PLACE].replace("source: open-photo", `source: [open-photo, ${source}]`) }), 'test-mill\\.yaml: claim "t": '],
    part: [(source) => addTo(PLACE, `shape: { parts: { door: { ${block(source)} } } }`), "shape\\.parts\\.door: "],
    dimension: [(source) => addTo(PLACE, `shape: { dimensions: { width: { number: 5, unit: m, ${block(source)} } } }`), "shape\\.dimensions\\.width: "],
    shows: [(source) => ({ [PHOTO]: publicFiles[PHOTO].replace("text: t", `text: t, source: ${source}`) }), "open-photo\\.yaml: shows 1: "],
    story: [(source) => ({ "data/stories.yaml": `[{ year: 1500, title: T, text: t, landscape: sand, source: ${source} }]` }), "stories\\.yaml: story 1500: "],
    layer: [(source) => ({ "data/subsurface.yaml": `[{ code: C, name: N, text: v, officialName: O, age: H, source: ${source} }]` }), 'subsurface\\.yaml: layer "C": '],
  };
  for (const [files, location] of Object.values(uses)) {
    accepts(t, { ...LEAD, ...files("closed-photo") });
    refuses(t, { ...LEAD, ...files("unread-book") }, new RegExp(`${location}source "unread-book" is a lead`));
  }
  refuses(t, { ...LEAD, ...addTo(PLACE, "photo: unread-book") }, /photo: source "unread-book" is a lead/);
});

test("a lead needs a title and where it was mentioned", (t) => {
  const lead = (fields) => ({ "data/sources/unread-book.yaml": `{ ${fields} }` });
  refuses(t, lead("status: lead, mentionedIn: M"), /unread-book\.yaml: "title" is missing/);
  refuses(t, lead("status: lead, title: T"), /unread-book\.yaml: "mentionedIn" is missing/);
  refuses(t, lead("status: lead, title: T, mentionedIn: 1900"), /"mentionedIn" must be text/);
  refuses(t, lead("status: read, title: T, mentionedIn: M"), /status can only be "lead"/);
  refuses(t, addTo(PHOTO, "mentionedIn: M"), /"mentionedIn" is only possible with "status: lead"/);
  for (const [field, value] of Object.entries({ image: "unread.jpg", viewpoint: "{}", shows: "[]" })) {
    refuses(t, lead(`status: lead, title: T, mentionedIn: M, ${field}: ${value}`), new RegExp(`unread-book\\.yaml: a lead cannot have "${field}"`));
  }
  // only at their own place, not anywhere in a shape
  for (const field of ["status", "mentionedIn", "evidence", "value"]) refuses(t, addTo(PLACE, `shape: { ${field}: x }`), new RegExp(`unknown field "${field}"`));
});

test("a block with its own check is refused where that check does not look", (t) => {
  const hidden = "{ geheim: Jan Verzonnen }";
  const claim = "about: feature, text: t, source: open-photo, certainty: certain";
  const photo = (viewpoint) => addTo("data/sources/closed-photo.yaml", `shows: [{ what: test-mill, text: t, certainty: certain }], viewpoint: ${viewpoint}`);
  const place = (fields) => ({ [PLACE]: `{ name: Proefmolen, kind: building, ${fields} }` });
  const shape = (value) => addTo(PLACE, `shape: ${value}`);
  const whole = (files) => Object.fromEntries(Object.entries(files).map(([file, text]) => [file, `[${text}]`]));
  const records = {
    evidence: [photo(`[{ evidence: ${hidden} }]`), photo(`[[{ evidence: ${hidden} }]]`), photo(`{ evidence: [${hidden}] }`), photo(`{ evidence: [[${hidden}]] }`),
      photo(`{ center: [{ evidence: ${hidden} }] }`), whole(photo(`{ evidence: ${hidden} }`))],
    value: [place(`claims: [[{ ${claim}, value: ${hidden} }]]`), place(`claims: { ${claim}, value: ${hidden} }`), place(`claims: [{ ${claim}, value: [${hidden}] }]`),
      place(`claims: [{ ${claim}, value: [[${hidden}]] }]`), place(`claims: [{ ${claim}, location: [{ value: ${hidden} }] }]`), whole(place(`claims: [{ ${claim}, value: ${hidden} }]`))],
    dimensions: [shape(`[{ dimensions: ${hidden} }]`), shape(`[[{ dimensions: ${hidden} }]]`), shape(`{ dimensions: [${hidden}] }`), shape(`{ dimensions: [[${hidden}]] }`),
      shape(`{ parts: [{ dimensions: ${hidden} }] }`), whole(shape(`{ dimensions: ${hidden} }`))],
  };
  for (const [key, list] of Object.entries(records)) for (const files of list) {
    const m = build(t, files);
    assert.equal(m.read("public/data.json"), null, JSON.stringify(files));
    assert.equal(m.out.status, 1);
    assert.match(m.out.stderr, new RegExp(`unknown field "${key}"|${key}: must be a block`), JSON.stringify(files));
  }
});

test("evidence points need name, rd and pixel", (t) => {
  const point = "{ name: H, rd: [145001, 375002], nap: 30.5, pixel: [120, null], error: 3, margin: 0.2, check: true }";
  const line = "{ name: N, from: [145001, 375002, 35], to: [145005, 375002, 35], pixels: [[130, 90], [310, 95]], error: 2 }";
  const good = `subject: [145000, 375000], distances: [20, 40], subjectMargin: 1, eyeAboveGround: [1.6, 0.2], focalLength: [1000, 50], center: [500, 400, 20], points: [${point}], lines: [${line}]`;
  const viewpoint = "rd: [145000, 375050], margin: 2, eyeHeight: 32, bearing: 180, pitch: 0, roll: 0, size: [1000, 800], focalLength: 1000, center: [500, 400], certainty: probable, text: t, provenance: h";
  const files = (evidence) => addTo("data/sources/closed-photo.yaml", `shows: [{ what: test-mill, text: t, certainty: certain }], viewpoint: { ${viewpoint}, evidence: ${evidence} }`);
  const m = accepts(t, files(`{ ${good} }`));
  assert.equal(JSON.parse(m.read("public/data.json")).sources["closed-photo"].viewpoint.evidence.points[0].name, "H");
  accepts(t, files(`{ ${good.replace(`, points: [${point}]`, "")} }`));
  for (const [from, to, message] of [
    ["name: H, ", "", 'points 1: "name"'], ["rd: [145001, 375002], ", "", 'points 1: "rd"'], ["pixel: [120, null], ", "", 'points 1: "pixel"'],
    ["[120, null]", "[null, null]", 'points 1: "pixel"'], ["nap: 30.5, ", "", 'points 1: "nap"'], ["error: 3", "error: 0", 'points 1: "error"'],
    ["margin: 0.2", "margin: -1", 'points 1: "margin"'], ["check: true", "check: false", 'points 1: "check"'], ["check: true", "secret: x", 'points 1: unknown field "secret"'],
    ["from: [145001, 375002, 35]", "from: [145001, 375002]", 'lines 1: "from"'], ["[[130, 90], [310, 95]]", "[]", 'lines 1: "pixels"'],
    ["subject: [145000, 375000], ", "", '"subject"'], ["distances: [20, 40], ", "", '"distances"'], ["[20, 40]", "[0, 40]", '"distances"'], ["[1.6, 0.2]", "1.6", '"eyeAboveGround"'], ["[500, 400, 20]", "[500, 400]", '"center"'],
    ["subjectMargin", "secret", 'unknown field "secret"'], [`, points: [${point}], lines: [${line}]`, "", '"points" or "lines"'], [`[${point}]`, "[null]", '"points" must be a list of blocks'],
  ]) refuses(t, files(`{ ${good.replace(from, to)} }`), new RegExp(`closed-photo\\.yaml: viewpoint\\.evidence: ${message}`));
  refuses(t, files(""), /viewpoint\.evidence: must be a block/);
});

test("a value needs a number and a unit", (t) => {
  const files = (value) => ({ [PLACE]: publicFiles[PLACE].replace("text: t", `text: t, value: ${value}`) });
  const m = accepts(t, files("{ property: roof.ridge, number: 5.2, unit: m, range: [4.9, 5.4] }"));
  assert.equal(JSON.parse(m.read("public/data.json")).places[0].claims[0].value.number, 5.2);
  for (const [value, message] of [
    ["{ property: height, unit: m }", '"number"'], ["{ property: height, number: high, unit: m }", '"number"'],
    ["{ property: height, number: 5 }", 'unit "undefined"'], ["{ property: height, number: 5, unit: feet }", 'unit "feet"'],
    ["{ number: 5, unit: m }", '"property"'], ["{ property: Hoogte van het dak, number: 5, unit: m }", '"property"'],
    ["{ property: true, number: 5, unit: m }", '"property"'], ["{ property: [roof], number: 5, unit: m }", '"property"'],
    ["{ property: height, number: 5, unit: m, range: [6, 7] }", '"range"'], ["{ property: height, number: 5, unit: m, range: 6 }", '"range"'],
    ["{ property: height, number: 5, unit: m, secret: x }", 'unknown field "secret"'], ["5", "must be a block"],
  ]) refuses(t, files(value), new RegExp(`test-mill\\.yaml: claim "t": value: ${message}`));
});

const dimension = (number, fields = "unit: m, text: t, source: open-photo, certainty: possible") => `{ number: ${number}, ${fields} }`;
const PART = "text: t, source: open-photo, certainty: certain";
const posts = (fields) => addTo(PLACE, `shape: { model: gate-posts, bearing: 0, opening: 3, post: 0.5, height: 2, plate: [0.7, 0.1], pyramid: 0.3, parts: { posts: { ${PART} }, capping: { ${PART} } }, ${fields} }`);

test("a dimension with a dotted name lands at that key in the shape", (t) => {
  const shapeOf = (files) => JSON.parse(accepts(t, files).read("public/data.json")).places[0].shape;
  const annex = "length: 3, depth: 3, ridge: 3, eaves: 2, door: [1, 2, 0, 2]";
  const portal = "{ glazedFront: [1, 2, 0, 2], canopy: 2.5, door: [1, 2] }";
  const inPart = shapeOf(addTo(PLACE, `shape: { model: flat-roof, facing: 0, parts: {
    building: { ${PART}, length: 10, depth: 8, cornice: 4.2 }, openings: { ${PART}, windows: [], shutters: [], portal: ${portal} },
    chimneys: { ${PART}, sizes: [[1, 2, 1, 2, 5]] }, annex: { ${PART}, ${annex} }, rearAnnex: { ${PART}, length: 2 } }, dimensions: { building.height: ${dimension(4)} } }`));
  assert.equal(inPart.parts.building.height, 4);
  assert.equal(inPart.dimensions["building.height"].certainty, "possible"); // the evidence stays, the wiki shows it

  // a block of which every number is a dimension need not be there, and the private overlay reads the same record again
  const details = ["carriage", "inventedCarriageDetails"].map((name) => `${name}: { ${PART} }`).join(", ");
  const sizes = Object.entries({ length: 7, width: 2, height: 3, wheelbase: 2, wheelDiameter: 0.8 }).map(([key, number]) => `sizes.carriage.${key}: ${dimension(number)}`).join(", ");
  const tram = shapeOf({ ...privateFiles, ...addTo(PLACE, `shape: { model: tram, trams: [{ name: T, years: { from: 1900, to: 1910 }, center: [145000, 375000], vehicles: [carriage] }], parts: { ${details} },
    track: { sections: [{ name: S, margin: 1, points: [[144900, 375000], [145100, 375000]] }] }, dimensions: { ${sizes}, track.gauge: ${dimension(1.067)} } }`) });
  assert.deepEqual([tram.sizes.carriage.length, tram.track.gauge], [7, 1.067]);

  assert.equal(shapeOf(addTo(PLACE, `shape: { width: 5, dimensions: { ridge: ${dimension(6)} } }`)).ridge, 6); // a simple building
  const list = addTo(PLACE, `shape: { model: gate-posts, bearing: 0, opening: 3, post: 0.5, height: 2, pyramid: 0.3, parts: { posts: { ${PART} }, capping: { ${PART} } }, dimensions: { plate: ${dimension("[0.7, 0.1]")} } }`);
  assert.deepEqual(shapeOf(list).plate, [0.7, 0.1]);
});

test("a dimension whose name is no key of the model is refused", (t) => {
  for (const name of ["wheelbase", "openning", "posts", "capping", "gates", "parts", "posts.height", "cap.ridge", "parts.posts.height", "__proto__.height", "anchor"]) {
    refuses(t, posts(`dimensions: { ${name}: ${dimension(1)} }`), new RegExp(`test-mill\\.yaml: shape\\.dimensions\\.${name}: is no key`));
  }
  refuses(t, addTo(PLACE, `shape: { dimensions: { cap.ridge: ${dimension(1)} } }`), /shape\.dimensions\.cap\.ridge: is no key/);
  refuses(t, posts(`dimensions: { height: ${dimension(1)} }`), /shape\.dimensions\.height: .*also/);
  for (const [block, message] of [
    [dimension("high"), '"number"'], [dimension("[]"), '"number"'], [dimension("[[[1]]]"), '"number"'],
    [dimension(1, "text: t, source: open-photo, certainty: possible"), 'unit "undefined"'],
    [dimension(1, `unit: m-nap, ${PART}`), 'unit "m-nap"'], [dimension(1, `unit: m2, ${PART}`), 'unit "m2"'], [dimension(1, "unit: m, source: open-photo, certainty: possible"), '"text"'],
    [dimension(1, "unit: m, text: t, certainty: possible"), ".*source"], [dimension(1, "unit: m, text: t, source: open-photo"), "certainty"],
    [dimension(1, `unit: m, ${PART}, secret: x`), 'unknown field "secret"'], ["3", "must be a block"],
  ]) refuses(t, posts(`dimensions: { gate: ${block} }`), new RegExp(`shape\\.dimensions\\.gate: ${message}`));
  refuses(t, posts("dimensions: 3"), /shape\.dimensions: must be a block/);
  // the mansion reads parts.far: the name of a part is no size
  const { shape } = parse(readFileSync(new URL("../../data/places/kasteeltje-hapert.yaml", import.meta.url), "utf8"));
  const mansion = JSON.stringify({ ...shape, dimensions: { ...shape.dimensions, far: { number: 1, unit: "m", text: "t", source: "open-photo", certainty: "possible" } } }, (key, value) => (key === "source" ? "open-photo" : value));
  refuses(t, addTo(PLACE, `shape: ${mansion}`), /shape\.dimensions\.far: is no key/);
  // a model that stops halfway did not read every key, so it says nothing about the names
  const stopped = build(t, addTo(PLACE, `shape: { model: flat-roof, facing: 0, parts: { annex: { ${PART} } }, dimensions: { annex.depth: ${dimension(3)} } }`)).out.stderr;
  assert.match(stopped, /the model cannot be built/);
  assert.doesNotMatch(stopped, /is no key/);
});

test("a lead about a photo is not on the work list of photos without a place", (t) => {
  const lead = "{ title: Ongelezen, kind: photo, status: lead, mentionedIn: Literatuurlijst }";
  const list = accepts(t, { "raw/.keep": "", "data/sources/unread-photo.yaml": lead }).read("raw/photos-without-place.md");
  assert.match(list, /`closed-photo`/);
  assert.doesNotMatch(list, /unread-photo/);
});

test("the open questions are in the built data", (t) => {
  const wantedOf = (files) => JSON.parse(accepts(t, files).read("public/data.json")).wanted;
  assert.deepEqual(wantedOf({ "data/wanted.yaml": '[{ text: "Een open vraag?" }]' }), [{ text: "Een open vraag?" }]);
  assert.deepEqual(wantedOf({}), []);
  for (const question of ["{}", "{ text: 1 }"]) refuses(t, { "data/wanted.yaml": `[${question}]` }, /wanted\.yaml: .*"text"/);
});

test("a place can have other names in some years, and wrong years are refused", (t) => {
  const named = (names) => addTo(PLACE, `names: ${names}`);
  accepts(t, named("[{ name: A, to: 1900 }, { name: B, from: 1901 }]"));
  for (const names of ["A", "[]", "[{ name: A }]", "[{ from: 1900 }]", "[{ name: A, from: 1901, to: 1900 }]", "[{ name: A, from: \"1900\" }]"]) refuses(t, named(names), /names must be a list of/);
  refuses(t, named("[{ name: A, to: 1900 }, { name: B, from: 1900 }]"), /names: the years of two names overlap/);
});

test("a public source with a withheld image needs a link to where it can be seen", (t) => {
  const source = (more) => ({ "data/sources/unlinked.yaml": `{ title: T, kind: photo, license: unknown, attribution: N, image: unlinked.jpg${more} }` });
  refuses(t, source(""), /sources\/unlinked\.yaml: source "unlinked" .*withheld.*add "url"/);
  accepts(t, source(', url: "https://example.org/unlinked"'));
});

test("a withheld photo is marked when another source has the same url, because that page is not the photo", (t) => {
  const source = (more) => `{ title: T, license: unknown, attribution: N, url: "https://example.org/group", ${more} }`;
  const m = accepts(t, { "data/sources/withheld.yaml": source("kind: photo, image: gone.jpg"), "data/sources/page.yaml": source("kind: website") });
  const { sources } = JSON.parse(m.read("public/data.json"));
  assert.deepEqual(["withheld", "page", "closed-photo"].map((id) => sources[id].sharedUrl), [true, undefined, undefined]);
});

test("text is never a number, and a contributor has a name", (t) => {
  refuses(t, { [PHOTO]: publicFiles[PHOTO].replace("attribution: Niemand", "attribution: 1984") }, /open-photo\.yaml: "attribution" must be text/);
  refuses(t, { "data/contributors.yaml": "[{ contribution: photo }]" }, /contributors\.yaml: every contributor needs a "name"/);
});

test("the sources that the viewer names by id cannot be missing", (t) => {
  const { "data/sources/bag.yaml": _, ...files } = publicFiles;
  const m = make(files); t.after(() => rmSync(m.folder, { recursive: true }));
  assert.equal(m.out.status, 1);
  assert.match(m.out.stderr, /data\/sources\/bag\.yaml: is missing/);
});

test("an empty text key is refused", (t) => {
  refuses(t, { "data/sources/noted.yaml": "{ title: T, kind: book, license: CC0-1.0, attribution: N, note: }" }, /"note" must be text, not empty, a number, a list or a block/);
});

test("an image with a GPS position is refused", (t) => {
  // JPEG start, one APP1 block with a TIFF directory of one tag, JPEG end
  const jpeg = (tag, isLittle) => {
    const tiff = Buffer.alloc(26); tiff.write(isLittle ? "II" : "MM", "latin1");
    const write = (value, at, size) => (isLittle ? tiff.writeUIntLE(value, at, size) : tiff.writeUIntBE(value, at, size));
    write(42, 2, 2); write(8, 4, 4); write(1, 8, 2); write(tag, 10, 2);
    const block = Buffer.concat([Buffer.from("Exif\0\0"), tiff]);
    return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, block.length + 2]), block, Buffer.from([0xff, 0xd9])]);
  };
  const withImage = (image) => ({
    "data/sources/photo.yaml": "{ title: T, kind: photo, license: CC0-1.0, attribution: N, image: photo.jpg }",
    "public/images/photo.jpg": image, "public/images/thumbnails/photo.jpg": createHash("sha1").update(image).digest("hex"),
  });
  for (const isLittle of [true, false]) refuses(t, withImage(jpeg(0x8825, isLittle)), /"public\/images\/photo\.jpg" holds a GPS position: remove the metadata/);
  const gps = jpeg(0x8825, true);
  const filled = Buffer.concat([gps.subarray(0, 2), Buffer.from([0xff]), gps.subarray(2)]); // a fill byte before the block
  const xmp = Buffer.from("<rdf:Description exif:GPSLatitude=\"51,22.2N\"/>");
  for (const image of [filled, xmp]) refuses(t, withImage(image), /holds a GPS position/);
  accepts(t, withImage(jpeg(0x0110, true))); // the name of the camera is fine
});

test("no mail address or phone number in a public record", (t) => {
  const found = (file, key) => new RegExp(`${file}: "${key.replaceAll(".", "\\.")}" holds a mail address or phone number`);
  const note = (text) => ({ "data/sources/noted.yaml": `{ title: T, kind: book, license: CC0-1.0, attribution: N, note: ${JSON.stringify(text)} }` });
  for (const phone of ["06 12345678", "0031 6 12345678", "0612345678", "06 - 12 34 56 78", "+31 6 12345678", "+31(0)612345678", "040-1234567", "0497 381234", "(0497) 38 12 34", "06\u00a012345678", "06\n12345678", "06/12345678", "0497/381234", "06\u201312345678"]) {
    refuses(t, note(`Bel ${phone} even.`), found("noted\\.yaml", "note"));
  }
  refuses(t, note("Mail iemand@example.org."), found("noted\\.yaml", "note"));
  for (const [files, pattern] of [
    [{ "data/places/test-mill.yaml": publicFiles["data/places/test-mill.yaml"].replace("text: t", "text: iemand@example.org") }, found("test-mill\\.yaml", "claims.0.text")],
    [{ "data/stories.yaml": "[{ year: 1500, title: T, text: 06 12345678, landscape: sand, source: open-photo }]" }, found("stories\\.yaml", "0.text")],
    [{ "data/subsurface.yaml": "[{ code: C, name: N, text: 06 12345678, officialName: O, age: H, source: open-photo }]" }, found("subsurface\\.yaml", "0.text")],
    [{ "data/wanted.yaml": "[{ text: iemand@example.org }]" }, found("wanted\\.yaml", "0.text")],
    [{ "data/contributors.yaml": "[{ name: N, contribution: 06 12345678 }]" }, found("contributors\\.yaml", "0.contribution")],
  ]) refuses(t, files, pattern);
  for (const text of [
    "In 1896 en 1898, van 1935-05-15 tot 05-05-1945 12 uur.",
    "Op 05/05/1945 12 uur.",
    "Postcode 5527 AA of 5527AB, huisnummer 12.",
    "Tekeningen 2.86.101 tot en met 2.86.103, foto BBA0703712345.",
    "Pand 0770100000012345, 10 x 15 cm, 0,756 m, 145112.8 375866.5.",
    "Zie https://example.org/item/0612345678?id=0497381234 voor de foto.",
  ]) accepts(t, note(text));
});

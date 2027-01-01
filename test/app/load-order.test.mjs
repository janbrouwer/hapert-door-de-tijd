// Guards the load order of src/: files that import each other must not use each other's names while loading, or the visitor gets a blank page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAst } from 'vite';

// Array methods that call their argument at once
const EAGER = /^(map|flatMap|filter|forEach|find|findIndex|some|every|sort|reduce)$/;
const isFunction = (node) => /Function/.test(node?.type);

/** The relative .js imports of one file, as local name to path. An import without names is listed under its path. */
function importsOf(file, body) {
  const imports = body.filter((n) => n.type === 'ImportDeclaration' && /^\.{1,2}\/.*\.js$/.test(n.source.value));
  return new Map(
    imports.flatMap((n) => {
      const target = posix.join(posix.dirname(file), n.source.value);
      return n.specifiers.length ? n.specifiers.map((s) => [s.local.name, target]) : [[target, target]];
    }),
  );
}

/** The functions declared at the top of a file, by name. */
function functionsOf(body) {
  return new Map(
    body.flatMap((n) => {
      const declaration = n.declaration ?? n;
      if (declaration.type === 'FunctionDeclaration') return [[declaration.id.name, declaration]];
      const variables = (declaration.declarations ?? []).filter((v) => isFunction(v.init));
      return variables.map((v) => [v.id.name, v.init]);
    }),
  );
}

/** All files that loading this file leads to. */
function reachableFrom(file, modules, seen = new Set()) {
  for (const target of modules.get(file)?.imports.values() ?? []) {
    if (seen.has(target)) continue;
    seen.add(target);
    reachableFrom(target, modules, seen);
  }
  return seen;
}

/** Calls onRead for every name that running the top of a file reads, also through its own functions that run then. */
function walkAtLoad(body, onRead) {
  const own = functionsOf(body);
  const done = new Set();
  const run = (fn) => {
    if (!fn || done.has(fn)) return;
    done.add(fn);
    walk(fn.params);
    walk(fn.body);
  };
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(walk);
    if (isFunction(node) || node.type === 'ImportDeclaration') return; // runs later, or reads nothing
    if (node.type === 'ExportNamedDeclaration' && !node.declaration) return;
    if (node.type === 'Identifier') onRead(node.name);
    // in x.name and { name: value } the name is not a read
    if (node.type === 'MemberExpression' && !node.computed) return walk(node.object);
    if (/^(Property|MethodDefinition|PropertyDefinition)$/.test(node.type) && !node.computed) return walk(node.value);
    if (node.type === 'CallExpression') {
      run(own.get(node.callee.name));
      if (isFunction(node.callee)) run(node.callee);
      if (EAGER.test(node.callee.property?.name))
        node.arguments.forEach((a) => run(isFunction(a) ? a : own.get(a.name)));
    }
    Object.values(node).forEach(walk);
  };
  walk(body);
}

/** The reads at load time of a name from a file that imports back, as "file: name". files: Map of path to source text. */
// Limit: it does not see a function passed to another module that calls it at once (makeStoryRow, makePhotoMode).
// It follows only top-level functions called by name and the listed array methods, not `new`, local functions, object methods or callbacks of other calls.
// A local name equal to an imported one is reported: rename the local
function readsAtLoad(files) {
  const modules = new Map(
    [...files].map(([file, code]) => {
      const { body } = parseAst(code);
      return [file, { body, imports: importsOf(file, body) }];
    }),
  );
  const reaches = new Map([...modules.keys()].map((file) => [file, reachableFrom(file, modules)]));
  const found = [];
  for (const [file, { body, imports }] of modules) {
    walkAtLoad(body, (name) => {
      if (imports.has(name) && reaches.get(imports.get(name)).has(file)) found.push(`${file}: ${name}`);
    });
  }
  return found;
}

test('no file under src/ reads a name at load time from a file that imports it back', () => {
  const root = fileURLToPath(new URL('../../src/', import.meta.url));
  const names = readdirSync(root, { recursive: true }).filter((name) => name.endsWith('.js'));
  const files = new Map(names.map((name) => [name.replaceAll('\\', '/'), readFileSync(root + name, 'utf8')]));
  const found = readsAtLoad(files);
  assert.deepEqual(found, [], `read while loading: ${found.join('; ')}`);
});

test('the check finds a read at load time between two files that import each other, not one inside a function', () => {
  const other = "import { a } from './a.js';\nexport const b = () => a;\n";
  const pair = (read) =>
    new Map([
      ['a.js', `import { b } from './b.js';\nexport const a = 1;\n${read}\n`],
      ['b.js', other],
    ]);
  assert.deepEqual(readsAtLoad(pair('const first = b;')), ['a.js: b']);
  assert.deepEqual(readsAtLoad(pair('const later = () => b;')), []);
  assert.deepEqual(readsAtLoad(pair('class Own { b() {} }')), []);
  assert.deepEqual(readsAtLoad(pair('export { b };')), []);
});

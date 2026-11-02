const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/components/ui/document-viewer.tsx');
const component = new Module(filename, module);
component.filename = filename;
component.paths = Module._nodeModulePaths(path.dirname(filename));
const originalRequire = component.require.bind(component);
component.require = id => id === './pdf-viewer' || id === './image-viewer' ? () => null : originalRequire(id);
component._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, filename);
const { documentKind } = component.exports;
test('protected logbook and report URLs retain image/PDF detection', () => {
  for (const ext of ['JPG', 'jpeg', 'png', 'webp', 'gif', 'avif']) {
    assert.equal(documentKind(`/files/downloadByUrl?url=${encodeURIComponent(`applications/member/report.${ext}`)}&token=test`), 'image');
  }
  assert.equal(documentKind('/files/downloadByUrl?url=applications%2Fmember%2Freport.pdf&token=test'), 'pdf');
});
test('MIME type resolves extensionless IDs and takes precedence over filenames', () => {
  assert.equal(documentKind('/files/download/id', 'image/png'), 'image');
  assert.equal(documentKind('/report.pdf', 'image/jpeg; charset=binary'), 'image');
  assert.equal(documentKind('/files/download/id', 'application/pdf'), 'pdf');
  assert.equal(documentKind('/files/download/id', 'text/html'), null);
  assert.equal(documentKind('/files/download/id?token=photo.png'), null);
});

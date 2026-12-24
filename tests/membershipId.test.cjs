const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

test('mentor lookup, verification and both removal paths keep the ID in one URL segment', async () => {
  const calls = [];
  const record = async url => { calls.push(url); return { data: {} }; };
  function service(name) {
    const filename = path.resolve(__dirname, '../src/services/' + name + '.services.ts');
    const loaded = new Module(filename, module);
    loaded.require = id => {
      assert.equal(id, '@/lib/axiosClient');
      return { axiosClient: { get: record, delete: record } };
    };
    loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText, filename);
    return loaded.exports[name + 'Services'];
  }
  const id = 'RIQS/2026/PrQS/0011';
  const encoded = 'RIQS%2F2026%2FPrQS%2F0011';
  const directory = service('public');
  await directory.getMentorById(id);
  await directory.verifyMember(id);
  assert.ok(directory.getVerifyPhotoUrl(id).endsWith('/members/verify/' + encoded + '/photo'));
  await service('applicant').deleteMentorshipOption('app', id);
  await service('teacher').deleteMentorshipOption('app', id);
  assert.deepEqual(calls, ['/members/mentors/' + encoded, '/members/verify/' + encoded,
    '/education/mentorship/app/options/' + encoded, '/teacher/application/app/mentorship/' + encoded]);
});

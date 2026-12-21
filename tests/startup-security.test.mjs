import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('release startup does not execute the injected init payload and ignores secret environment files',()=>{
 const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
 for(const script of ['dev','build','start'])assert.match(pkg.scripts[script],/^next (?:dev|build|start)(?:\s|$)/);
 assert.equal(fs.existsSync('init'),false);
 const ignore=fs.readFileSync('.gitignore','utf8').split(/\r?\n/);assert.ok(ignore.includes('.env*'));
 const config=fs.readFileSync('next.config.mjs','utf8');assert.ok(!config.includes('createRequire'));assert.ok(!/\beval\s*\(|\bFunction\s*\(/.test(config));
});
test('Supervisor setup has no default school and keeps supervisor login independent of schools',()=>{
 const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
 assert.equal(pkg.scripts.seed,undefined);
 const database=fs.readFileSync('lib/db.mjs','utf8');
 assert.doesNotMatch(database,/INSERT INTO imy_schools\(id,name\) VALUES \('default'/);
 assert.match(database,/role='Supervisor' AND school_id IS NULL/);
 const login=fs.readFileSync('app/api/auth/route.js','utf8');
 assert.match(login,/LEFT JOIN imy_schools sch ON sch\.id=u\.school_id/);
 const reset=fs.readFileSync('scripts/reset-production-keep-supervisor.mjs','utf8');
 assert.ok(reset.indexOf('TRUNCATE TABLE')<reset.indexOf('ADD CONSTRAINT imy_staff_school_scope_check'));
 assert.match(reset,/Refusing to reset anything except the local imyitwarire database/);
});

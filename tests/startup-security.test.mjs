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

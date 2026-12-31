// Fails when a change comes without tests or docs. Usage: npm run test:coverage && npm run check:change
// BASE is what to compare with, PR_BODY the pull request's text.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { checkChange } from './lib/change-rules.mjs';

const git = (...args) => execFileSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8', maxBuffer: 200_000_000 });
const range = `${process.env.BASE || 'origin/main'}...HEAD`;

const { problems, notes } = checkChange({
  diff: git('diff', '--unified=0', '--no-color', '--no-ext-diff', '--no-renames', range),
  changed: git('diff', '--name-only', '--no-renames', range).split('\n').filter(Boolean),
  coverage: JSON.parse(readFileSync('coverage/coverage-final.json', 'utf8')),
  root: process.cwd(),
  body: process.env.PR_BODY ?? '',
});

const report = [...problems.map((text) => `✗ ${text}`), ...notes.map((text) => `· ${text}`)].join('\n');
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
if (problems.length) process.exit(1);

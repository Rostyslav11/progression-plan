import { describe, expect, it } from 'vitest';
import { addedLines, changedCoverage, checkChange, docsReason, isCode } from './change-rules.mjs';

const ROOT = '/repo';

/** Builds a diff in git's own format from { file: [first line, added lines] }. */
const diffOf = (files) =>
  Object.entries(files)
    .map(([file, [start, lines]]) =>
      [`diff --git a/${file} b/${file}`, `--- a/${file}`, `+++ b/${file}`, `@@ -1,0 +${start},${lines.length} @@`, ...lines.map((line) => `+${line}`)].join('\n'),
    )
    .join('\n');

/** Coverage in the test runner's format from { file: { line: times run } }. */
const coverageOf = (files) =>
  Object.fromEntries(
    Object.entries(files).map(([file, lines]) => [
      `${ROOT}/${file}`,
      {
        statementMap: Object.fromEntries(Object.keys(lines).map((line, id) => [id, { start: { line: Number(line) } }])),
        s: Object.fromEntries(Object.values(lines).map((count, id) => [id, count])),
      },
    ]),
  );

const check = (files, { coverage = {}, body = '', deleted = [] } = {}) =>
  checkChange({ diff: diffOf(files), changed: [...Object.keys(files), ...deleted], coverage: coverageOf(coverage), root: ROOT, body });

const CODE = { 'src/shared/a.ts': [1, ['one', 'two']] };
const TEST = { 'src/shared/a.test.ts': [1, ['it works']] };
const DOC = { '.doc-system/context/app/a.md': [1, ['about a']] };
const RAN = { 'src/shared/a.ts': { 1: 3, 2: 1 } };

describe('a change', () => {
  it('passes with code, a test and docs', () => {
    expect(check({ ...CODE, ...TEST, ...DOC }, { coverage: RAN })).toEqual({ problems: [], notes: ['Tests run 2 of 2 changed lines (100%).'] });
  });

  it('fails without a test', () => {
    const { problems } = check({ ...CODE, ...DOC }, { coverage: RAN });
    expect(problems).toEqual([expect.stringMatching(/without a test.*src\/shared\/a\.ts/)]);
  });

  it('does not take a deleted test for a test', () => {
    const { problems } = check({ ...CODE, ...DOC }, { coverage: RAN, deleted: ['src/shared/a.test.ts'] });
    expect(problems[0]).toMatch(/without a test/);
  });

  it('fails when tests run less than 80% of the changed lines, and says which', () => {
    const { problems } = check({ ...CODE, ...TEST, ...DOC }, { coverage: { 'src/shared/a.ts': { 1: 1, 2: 0 } } });
    expect(problems).toEqual([expect.stringMatching(/1 of 2 changed lines \(50%\).*src\/shared\/a\.ts:2/)]);
  });

  it('fails without docs, unless the pull request says why', () => {
    const files = { ...CODE, ...TEST };
    expect(check(files, { coverage: RAN }).problems).toEqual([expect.stringMatching(/\.doc-system/)]);
    const excused = check(files, { coverage: RAN, body: 'Fixes a typo.\n\nNo docs needed: only a label changed' });
    expect(excused.problems).toEqual([]);
    expect(excused.notes.join()).toContain('only a label changed');
  });

  it('does not count the docs index as docs', () => {
    const index = { '.doc-system/INDEX.md': [1, ['row']], '.doc-system/context/app/manifest.jsonl': [1, ['{}']] };
    expect(check({ ...CODE, ...TEST, ...index }, { coverage: RAN }).problems).toHaveLength(1);
  });

  it('fails when tests are switched off', () => {
    const lines = ["  it.skip('later', () => {})", 'test.describe.only("one", run)', 'array.skip(1)', `text = "it.skip('quoted')"`];
    expect(check({ 'src/shared/a.test.ts': [7, lines] }).problems).toEqual([
      'src/shared/a.test.ts:7 switches tests off. Fix the test or take it out.',
      'src/shared/a.test.ts:8 switches tests off. Fix the test or take it out.',
    ]);
  });

  it('asks nothing of docs, styles and pictures', () => {
    const files = { 'README.md': [1, ['hi']], 'src/app/globals.css': [1, ['a {}']], 'assets/icon.svg': [1, ['<svg/>']] };
    expect(check(files)).toEqual({ problems: [], notes: ['No code changed, so no tests or docs are asked for.'] });
  });

  it('points out a change to the checks themselves', () => {
    expect(check({ '.github/workflows/check.yml': [1, ['on: push']] }).notes[0]).toContain('.github/workflows/check.yml');
  });

  it('asks for tests when code is only deleted', () => {
    expect(check(DOC, { deleted: ['src/shared/a.ts'] }).problems).toEqual([expect.stringMatching(/without a test/)]);
  });
});

describe('isCode', () => {
  it('covers everything that runs, and no tests', () => {
    for (const file of ['src/app/page.tsx', 'scripts/migrate.mjs', 'migrations/0001_init.sql', 'public/sw.js', 'next.config.ts']) expect(isCode(file)).toBe(true);
    for (const file of ['src/a.test.tsx', 'e2e/app.test.ts', 'src/test/db.ts', 'README.md', 'package.json']) expect(isCode(file)).toBe(false);
  });
});

describe('addedLines', () => {
  it('numbers lines across several places in a file', () => {
    const diff = [
      'diff --git a/x.ts b/x.ts', '--- a/x.ts', '+++ b/x.ts',
      '@@ -3 +3,2 @@ function a() {', '-old', '+new', '+++ counter',
      '@@ -10,0 +12 @@', '+last',
      'diff --git a/gone.ts b/gone.ts', '--- a/gone.ts', '+++ /dev/null', '@@ -1 +0,0 @@', '-bye',
    ].join('\n');
    expect([...addedLines(diff)]).toEqual([
      ['x.ts', [{ line: 3, text: 'new' }, { line: 4, text: '++ counter' }, { line: 12, text: 'last' }]],
    ]);
  });
});

describe('changedCoverage', () => {
  it('counts a line as run only if everything on it ran, and skips lines with no code', () => {
    const coverage = {
      [`${ROOT}/src/a.ts`]: { statementMap: { 0: { start: { line: 1 } }, 1: { start: { line: 1 } }, 2: { start: { line: 2 } } }, s: { 0: 1, 1: 0, 2: 4 } },
    };
    const added = new Map([['src/a.ts', [{ line: 1 }, { line: 2 }, { line: 3 }]], ['scripts/run.mjs', [{ line: 1 }]]]);
    expect(changedCoverage(added, coverage, ROOT)).toEqual({ covered: 1, total: 2, missed: ['src/a.ts:1'] });
  });
});

describe('docsReason', () => {
  it('needs a real reason on a line of its own', () => {
    expect(docsReason('no docs needed: refactor, same behaviour')).toBe('refactor, same behaviour');
    for (const body of ['', 'No docs needed:', 'No docs needed: x', 'I think no docs needed: refactor, same behaviour', 'No docs needed: <reason>']) {
      expect(docsReason(body)).toBeNull();
    }
  });
});

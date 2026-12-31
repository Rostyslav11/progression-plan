import path from 'node:path';

/** Share of changed lines that tests have to run. */
export const MIN_COVERED = 0.8;

/** Code whose lines are counted. vitest.config.mts reads these, so the two never differ. */
export const COVERAGE_INCLUDE = ['src/**/*.{ts,tsx}', 'scripts/lib/**/*.mjs', 'public/sw.js'];
export const COVERAGE_EXCLUDE = ['**/*.test.*', 'src/test/**', '**/*.d.ts'];

/** The rules themselves. Changing them is allowed, but never quietly. */
const GUARDS = ['scripts/check-change.mjs', 'scripts/lib/change-rules.mjs', '.github/workflows/check.yml', 'vitest.config.mts'];

const isTest = (/** @type {string} */ file) => /\.test\.[a-z]+$/.test(file) || file.startsWith('e2e/');
const isTestHelp = (/** @type {string} */ file) => file.startsWith('src/test/');
const isDoc = (/** @type {string} */ file) => /^\.doc-system\/(context|processes)\/.+\.md$/.test(file);

/** Anything that changes how the app behaves. Styles are left out: a unit test cannot see them. */
export const isCode = (/** @type {string} */ file) =>
  !isTest(file) &&
  !isTestHelp(file) &&
  (/^(src|scripts)\/.+\.(ts|tsx|js|mjs)$/.test(file) || /^migrations\/.+\.sql$/.test(file) || file === 'public/sw.js' || file === 'next.config.ts');

const isCounted = (/** @type {string} */ file) => isCode(file) && (/^src\//.test(file) || /^scripts\/lib\//.test(file) || file === 'public/sw.js');

/**
 * Reads `git diff --unified=0`: for each file still there, the added lines with their numbers.
 *
 * @param {string} diff
 * @returns {Map<string, { line: number, text: string }[]>}
 */
export function addedLines(diff) {
  /** @type {Map<string, { line: number, text: string }[]>} */
  const files = new Map();
  let current = null;
  let line = 0;
  let inHunk = false;
  for (const text of diff.split('\n')) {
    if (text.startsWith('diff --git ')) {
      current = null;
      inHunk = false;
    } else if (!inHunk && text.startsWith('+++ ')) {
      const name = text.slice(4).trim();
      if (name === '/dev/null') continue;
      current = [];
      files.set(name.replace(/^"?b\//, '').replace(/"$/, ''), current);
    } else if (text.startsWith('@@')) {
      line = Number(/\+(\d+)/.exec(text)?.[1]);
      inHunk = true;
    } else if (inHunk && current && text.startsWith('+')) {
      current.push({ line, text: text.slice(1) });
      line += 1;
    }
  }
  return files;
}

/**
 * Counts how many changed lines the tests ran. A line with no statement on it, such as a
 * comment or a bracket, counts as neither.
 *
 * @param {Map<string, { line: number }[]>} added
 * @param {Record<string, { statementMap: Record<string, { start: { line: number } }>, s: Record<string, number> }>} coverage
 *   coverage-final.json, by absolute path
 */
export function changedCoverage(added, coverage, root) {
  const byFile = new Map(Object.entries(coverage).map(([file, data]) => [path.relative(root, file).split(path.sep).join('/'), data]));
  let covered = 0;
  let total = 0;
  const missed = [];
  for (const [file, lines] of added) {
    if (!isCounted(file)) continue;
    const data = byFile.get(file);
    if (!data) continue;
    /** @type {Map<number, boolean>} */
    const ran = new Map();
    for (const [id, { start }] of Object.entries(data.statementMap)) {
      ran.set(start.line, (ran.get(start.line) ?? true) && data.s[id] > 0);
    }
    for (const { line } of lines) {
      if (!ran.has(line)) continue;
      total += 1;
      if (ran.get(line)) covered += 1;
      else missed.push(`${file}:${line}`);
    }
  }
  return { covered, total, missed };
}

/** The one way around the documentation rule: a line in the pull request that says why. */
export function docsReason(/** @type {string} */ body) {
  const reason = /^[ \t]*no docs needed:[ \t]*(\S.*)$/im.exec(body)?.[1]?.trim() ?? '';
  return reason.length >= 10 ? reason : null;
}

/**
 * @param {{ diff: string, changed: string[], coverage: any, root: string, body: string }} input
 *   `changed` holds every path in the diff, deleted ones too
 * @returns {{ problems: string[], notes: string[] }}
 */
export function checkChange({ diff, changed, coverage, root, body }) {
  const added = addedLines(diff);
  const problems = [];
  const notes = [];
  const code = changed.filter(isCode);

  const guards = changed.filter((file) => GUARDS.includes(file));
  if (guards.length) notes.push(`This change edits the checks themselves, so read it with care: ${guards.join(', ')}.`);

  for (const [file, lines] of added) {
    if (!isTest(file)) continue;
    for (const { line, text } of lines) {
      if (/^\s*(?:describe|it|test)(?:\.\w+)*\.(?:skip|only|todo|fixme)\b/.test(text)) {
        problems.push(`${file}:${line} switches tests off. Fix the test or take it out.`);
      }
    }
  }
  if (code.length === 0) {
    notes.push('No code changed, so no tests or docs are asked for.');
    return { problems, notes };
  }

  const hasTests = [...added].some(([file, lines]) => isTest(file) && lines.length > 0);
  if (!hasTests) problems.push(`Code changed without a test. Add or change one for: ${code.join(', ')}.`);

  const { covered, total, missed } = changedCoverage(added, coverage, root);
  const share = total === 0 ? 1 : covered / total;
  const text = `Tests run ${covered} of ${total} changed lines (${Math.floor(share * 100)}%).`;
  if (share < MIN_COVERED) {
    problems.push(`${text} At least ${MIN_COVERED * 100}% is needed. Not run: ${missed.slice(0, 40).join(', ')}.`);
  } else notes.push(text);

  if (!changed.some(isDoc)) {
    const reason = docsReason(body);
    if (reason) notes.push(`No docs changed. Reason given: ${reason}`);
    else {
      problems.push(
        'Code changed without a change in .doc-system/. Run /doc-sync, or put a line "No docs needed: <reason>" in the pull request.',
      );
    }
  }
  return { problems, notes };
}

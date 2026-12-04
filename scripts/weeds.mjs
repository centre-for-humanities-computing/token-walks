#!/usr/bin/env node
// Read the weed ledger as data: one line per wrongness found in passing, oldest
// first, with the day count since it was written.
//
// The ledger is append-only, so file order is age order; `list` adds the age
// between the date and the rest. A location carries an optional `:start-end`.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { inlineSpans, parseCitation } from './cite-check.mjs';
import { git } from './git.mjs';
import { branchIssue } from './loop-state.mjs';

export const WEEDS = '.omhu/WEEDS.md';

const DAY = 86_400_000;

// `- YYYY-MM-DD · what · path[:start-end] · found in`. The date is the first
// field and the rest split from the right, so a `·` inside the description is
// harmless.
const LINE = /^\s*-\s+(\d{4}-\d{2}-\d{2})\s+·\s+(.+)$/;

const LOCATION = /^(.*?)(?::(\d+(?:-\d+)?))?$/;

function location(text) {
	const [, path, range] = LOCATION.exec(text.trim());
	return { path, range: range ?? null };
}

export function parseWeeds(text) {
	const entries = [];
	String(text ?? '')
		.split(/\r?\n/)
		.forEach((line) => {
			const match = LINE.exec(line);
			if (!match) return;
			const fields = match[2].split(/\s+·\s+/);
			if (fields.length < 3) return;
			const found = fields.pop().trim();
			const { path, range } = location(fields.pop());
			entries.push({
				date: match[1],
				what: fields.join(' · ').trim(),
				path,
				range,
				found,
			});
		});
	return entries;
}

const WEEDS_BLOCK = /^\s*\*\*weeds:?\*\*\s*:?\s*$/i;

// The `**Weeds**` block of a walk or review comment: bullet lines, each with
// exactly one inline citation. A line that does not fit is malformed, not
// silently dropped.
export function parseWeedBlock(markdown) {
	const lines = String(markdown ?? '').split(/\r?\n/);
	const start = lines.findIndex((line) => WEEDS_BLOCK.test(line));
	if (start === -1) return { entries: [], malformed: [] };
	const entries = [];
	const malformed = [];
	for (let i = start + 1; i < lines.length; i += 1) {
		const line = lines[i];
		if (line.trim() === '') continue;
		if (!/^\s*-\s+/.test(line)) break;
		const text = line.replace(/^\s*-\s+/, '').trim();
		const spans = inlineSpans(text);
		const what = text
			.replace(/`[^`]+`/g, '')
			.replace(/\s+/g, ' ')
			.trim();
		if (spans.length !== 1 || what === '') {
			malformed.push({ line: i + 1, text: line.trim() });
			continue;
		}
		const parsed = parseCitation(spans[0]);
		const { path, range } = parsed
			? {
					path: parsed.path,
					range:
						parsed.start === parsed.end ? String(parsed.start) : `${parsed.start}-${parsed.end}`,
				}
			: location(spans[0]);
		entries.push({ what, path, range: range ?? null });
	}
	return { entries, malformed };
}

const words = (text) =>
	String(text ?? '')
		.toLowerCase()
		.match(/[\p{L}\p{N}]+/gu) ?? [];

// Same path, and at least 60% of the new description's words already appear in
// an existing one. A repeated weed is the same weed however it is phrased.
export function sameWeed(entry, existing) {
	const incoming = new Set(words(entry.what));
	if (incoming.size === 0) return false;
	return existing.some((old) => {
		if (old.path !== entry.path) return false;
		const oldWords = new Set(words(old.what));
		const shared = [...incoming].filter((word) => oldWords.has(word)).length;
		return shared / incoming.size >= 0.6;
	});
}

function recordWeeds(options, { cwd, today }) {
	if (options.source !== 'walk' && options.source !== 'review') {
		return { code: 2, stdout: '', stderr: 'weeds: --source must be walk or review\n' };
	}
	if (!options.from) {
		return { code: 2, stdout: '', stderr: 'weeds: record needs --from <comment-file>\n' };
	}
	const branch = git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']);
	const issue = branchIssue(branch);
	if (issue === null) {
		return {
			code: 2,
			stdout: '',
			stderr: `weeds: branch ${branch ?? '(unknown)'} has no issue number\n`,
		};
	}
	let markdown;
	try {
		markdown = readFileSync(resolve(cwd, options.from), 'utf8');
	} catch (error) {
		return {
			code: 2,
			stdout: '',
			stderr: `weeds: cannot read ${options.from}: ${error.message}\n`,
		};
	}
	let ledger;
	try {
		ledger = readFileSync(join(cwd, WEEDS), 'utf8');
	} catch {
		return { code: 2, stdout: '', stderr: `weeds: no ledger at ${WEEDS}\n` };
	}
	const dirty = git(cwd, ['status', '--porcelain', '--', WEEDS]);
	if (dirty === null) {
		return { code: 2, stdout: '', stderr: 'weeds: git could not read the ledger status\n' };
	}
	if (dirty.trim() !== '') {
		return { code: 2, stdout: '', stderr: `weeds: ${WEEDS} has uncommitted changes\n` };
	}
	const { entries, malformed } = parseWeedBlock(markdown);
	if (malformed.length > 0) {
		const [first] = malformed;
		return {
			code: 2,
			stdout: '',
			stderr: `weeds: ${options.from}:${first.line} is not one cited weed line\n`,
		};
	}
	for (const entry of entries) {
		const type = git(cwd, ['cat-file', '-t', `HEAD:${entry.path}`], { result: true });
		if (type.status !== 0) {
			return { code: 2, stdout: '', stderr: `weeds: ${entry.path} is not at HEAD\n` };
		}
	}
	const existing = parseWeeds(ledger);
	const fresh = [];
	let skipped = 0;
	for (const entry of entries) {
		if (sameWeed(entry, existing) || sameWeed(entry, fresh)) {
			skipped += 1;
			continue;
		}
		fresh.push(entry);
	}
	const found = `#${issue} ${options.source}`;
	const lines = fresh.map((entry) => {
		const at = entry.range ? `${entry.path}:${entry.range}` : entry.path;
		return `- ${today} · ${entry.what} · ${at} · ${found}`;
	});
	if (lines.length > 0) {
		writeFileSync(join(cwd, WEEDS), `${ledger.replace(/\s*$/, '')}\n${lines.join('\n')}\n`);
		const subject = `Weeds: record ${lines.length} found in the ${options.source}`;
		const commit = git(cwd, ['commit', '-m', subject, '-m', 'Kind: mechanical', '--', WEEDS], {
			result: true,
		});
		if (commit.status !== 0) {
			git(cwd, ['checkout', 'HEAD', '--', WEEDS], { result: true });
			return { code: 2, stdout: '', stderr: `weeds: commit failed: ${commit.stderr.trim()}\n` };
		}
	}
	const suffix = skipped > 0 ? ' (duplicate)' : '';
	return { code: 0, stdout: `recorded ${lines.length}, skipped ${skipped}${suffix}\n`, stderr: '' };
}

function dayNumber(date) {
	const [year, month, day] = date.split('-').map(Number);
	return Date.UTC(year, month - 1, day) / DAY;
}

// The local calendar date, so a hand-written date and "today" count the same days.
export function localDate(now = new Date()) {
	const month = String(now.getMonth() + 1).padStart(2, '0');
	const day = String(now.getDate()).padStart(2, '0');
	return `${now.getFullYear()}-${month}-${day}`;
}

// Whole days since the line's date; both are `YYYY-MM-DD` on the local calendar.
export function ageInDays(date, today = localDate()) {
	return dayNumber(today) - dayNumber(date);
}

export function weedsList(text, { today = localDate() } = {}) {
	return parseWeeds(text)
		.map((entry) => ({ ...entry, age: ageInDays(entry.date, today) }))
		.sort((a, b) => a.date.localeCompare(b.date));
}

export function formatWeed(entry) {
	const at = entry.range ? `${entry.path}:${entry.range}` : entry.path;
	return `${entry.date} · age ${entry.age}d · ${entry.what} · ${at} · ${entry.found}`;
}

export function readWeeds({ cwd = process.cwd(), today = localDate() } = {}) {
	let text = '';
	try {
		text = readFileSync(join(cwd, WEEDS), 'utf8');
	} catch {
		// A missing ledger is empty.
	}
	return weedsList(text, { today });
}

export function usage() {
	return `Usage: node scripts/weeds.mjs <list|check|record> [--json]

list prints each weed ledger line, oldest first, with its age in days:
  date · age Nd · what · path[:start-end] · found in
check prints the lines whose path no longer exists, marked "gone", and exits 0.
record --from <comment-file> --source walk|review appends the **Weeds** block's
new lines, dates them, and commits only the ledger. It prints
"recorded n, skipped m" and exits 0; malformed input or a dirty ledger exits 2.
--json prints the parsed lines instead. Exit codes: 0 ok, 2 usage or malformed`;
}

export function parseArgs(argv = []) {
	const options = { command: 'list', json: false, from: null, source: null };
	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i];
		if (arg === '--help' || arg === '-h') options.help = true;
		else if (arg === '--json') options.json = true;
		else if (arg === 'list' || arg === 'check' || arg === 'record') options.command = arg;
		else if (arg === '--from' || arg === '--source') {
			const value = argv[i + 1];
			if (value === undefined || value.startsWith('--')) throw new Error(`${arg} needs a value`);
			options[arg.slice(2)] = value;
			i += 1;
		} else if (arg.startsWith('--from=')) options.from = arg.slice('--from='.length);
		else if (arg.startsWith('--source=')) options.source = arg.slice('--source='.length);
		else throw new Error(`unknown argument ${arg}`);
	}
	return options;
}

export function runWeeds(argv = [], { cwd = process.cwd(), today = localDate() } = {}) {
	let options;
	try {
		options = parseArgs(argv);
	} catch (error) {
		return { code: 2, stdout: '', stderr: `weeds: ${error.message}\n` };
	}
	if (options.help) return { code: 0, stdout: `${usage()}\n`, stderr: '' };
	if (options.command === 'record') return recordWeeds(options, { cwd, today });
	const rows = readWeeds({ cwd, today });
	if (options.command === 'check') {
		const gone = rows
			.filter((entry) => !existsSync(join(cwd, entry.path)))
			.map((entry) => ({ ...entry, gone: true }));
		const stdout = options.json
			? `${JSON.stringify(gone, null, 2)}\n`
			: gone.map((entry) => `${formatWeed(entry)} · gone\n`).join('');
		return { code: 0, stdout, stderr: '' };
	}
	const stdout = options.json
		? `${JSON.stringify(rows, null, 2)}\n`
		: rows.map((entry) => `${formatWeed(entry)}\n`).join('');
	return { code: 0, stdout, stderr: '' };
}

export function main() {
	const result = runWeeds(process.argv.slice(2));
	if (result.stdout) process.stdout.write(result.stdout);
	if (result.stderr) process.stderr.write(result.stderr);
	process.exitCode = result.code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

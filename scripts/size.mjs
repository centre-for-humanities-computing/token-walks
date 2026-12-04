#!/usr/bin/env node
// Answer whether a draft's slice and line counts fit the whole-issue ceiling.
//
// The two numbers live in .omhu.json beside sliceBudget, so /plan and
// /cultivate ask the same question through this one script.
import { pathToFileURL } from 'node:url';

import { loadConfig } from './forge.mjs';

export const EXIT = { ok: 0, fail: 1, split: 2 };

export function usage() {
	return `Usage: node scripts/size.mjs <slices> <lines>

Reads "sizeSlices" and "sizeLines" from .omhu.json and prints "ok" when a draft
fits, "split" when it is over either number.

Exit codes:
  0 the draft fits
  1 invalid config or argument
  2 the draft is over a size and should be split`;
}

const fail = (message) => ({ code: EXIT.fail, stdout: '', stderr: `size: ${message}\n` });

function count(value, name) {
	const number = Number(value);
	if (!Number.isInteger(number) || number < 0) {
		throw new Error(`${name} must be a non-negative integer`);
	}
	return number;
}

export function runSize(argv = [], { cwd = process.cwd() } = {}) {
	if (argv.includes('--help') || argv.includes('-h')) {
		return { code: EXIT.ok, stdout: `${usage()}\n`, stderr: '' };
	}
	if (argv.length !== 2) return fail('expected two arguments: <slices> <lines>');
	let slices;
	let lines;
	try {
		slices = count(argv[0], 'slices');
		lines = count(argv[1], 'lines');
	} catch (error) {
		return fail(error.message);
	}

	let config;
	try {
		config = loadConfig(cwd);
	} catch (error) {
		return fail(error.message);
	}
	const missing = ['sizeSlices', 'sizeLines'].filter(
		(key) => !Number.isInteger(config[key]) || config[key] < 0,
	);
	if (missing.length) return fail('set sizeSlices and sizeLines in .omhu.json');

	const split = slices > config.sizeSlices || lines > config.sizeLines;
	return {
		code: split ? EXIT.split : EXIT.ok,
		stdout: `${split ? 'split' : 'ok'}\n`,
		stderr: '',
	};
}

export function main() {
	const result = runSize(process.argv.slice(2));
	if (result.stdout) process.stdout.write(result.stdout);
	if (result.stderr) process.stderr.write(result.stderr);
	process.exitCode = result.code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

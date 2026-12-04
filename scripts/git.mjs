// The one place the workflow shells out to git.
//
// By default a caller gets stdout, or null when git could not run or exited
// non-zero. `{ result: true }` returns the raw spawn result for a caller that
// needs the exit status or stderr. `env` and `stdio` pass through to spawnSync.
import { spawnSync } from 'node:child_process';

export function git(cwd, args, { result = false, env, stdio } = {}) {
	const run = spawnSync('git', args, {
		cwd,
		encoding: 'utf8',
		...(env ? { env } : {}),
		...(stdio ? { stdio } : {}),
	});
	if (result) return run;
	return run.error || run.status !== 0 ? null : run.stdout;
}

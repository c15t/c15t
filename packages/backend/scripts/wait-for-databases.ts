/**
 * Waits until the Postgres and MySQL containers started by the `db:postgres`
 * and `db:mysql` tasks accept TCP connections, so `test:databases` can run
 * the suite against them. Docker may still be pulling the images when this
 * starts.
 */

const checks = [
	{
		name: 'Postgres',
		command: [
			'docker',
			'exec',
			'c15t-ci-postgres',
			'pg_isready',
			'-h',
			'127.0.0.1',
			'-U',
			'postgres',
		],
	},
	{
		// MySQL's first-boot server skips TCP, so a TCP ping only answers once
		// the real server is up.
		name: 'MySQL',
		command: [
			'docker',
			'exec',
			'c15t-ci-mysql',
			'mysqladmin',
			'ping',
			'-h',
			'127.0.0.1',
			'-uroot',
			'-pc15t',
			'--silent',
		],
	},
];

const deadline = Date.now() + 300_000;

for (const { name, command } of checks) {
	while (
		Bun.spawnSync(command, { stderr: 'ignore', stdout: 'ignore' }).exitCode !==
		0
	) {
		if (Date.now() > deadline) {
			throw new Error(`${name} did not accept connections within 5 minutes.`);
		}
		// oxlint-disable-next-line no-await-in-loop -- Polls until the server answers.
		await Bun.sleep(1000);
	}
	process.stdout.write(`${name} is ready.\n`);
}

// Prints the environment and working folder as JSON so a test can check the scrub.
process.stdout.write(JSON.stringify({ env: process.env, cwd: process.cwd() }));

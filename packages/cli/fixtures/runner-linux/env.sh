# Prints the environment (sorted KEY=VALUE lines) and the working folder, so a test can check
# the scrub, the login-shell PATH and the fresh run folder.
printenv | sort
echo "cwd=$PWD"

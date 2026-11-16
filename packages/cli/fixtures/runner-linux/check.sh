# Fixture "lesson" tests for the linux TestRunner contract: POSIX sh, no toolchain needed.
# Usage: sh check.sh {results}. Reads the learner's answer.txt, writes JUnit XML.
results="$1"
# Same file via the env var, so a contract test can prove both names point at one path.
if [ "$results" != "$QUESTIFY_RESULTS" ]; then exit 9; fi

read_trim() {
  if [ -f "$1" ]; then tr -d '[:space:]' < "$1"; else printf ''; fi
}
answer=$(read_trim answer.txt)
expect_ok() {
  if [ "$2" = "ok" ]; then
    printf '<testcase classname="%s" name="%s" time="0.001"/>' "$1" "$3"
  else
    printf '<testcase classname="%s" name="%s" time="0.001"><failure message="expected a different answer"/></testcase>' "$1" "$3"
  fi
}

body=""
case "$answer" in
  ''|*[!0-9]*) body="$body$(expect_ok visible.check bad 'answer is a number')" ;;
  *) body="$body$(expect_ok visible.check ok 'answer is a number')" ;;
esac
if [ "$answer" = "42" ]; then
  body="$body$(expect_ok visible.check ok 'answer is 42')"
else
  body="$body$(expect_ok visible.check bad 'answer is 42')"
fi
if [ -f tests_hidden/expected.txt ]; then
  expected=$(read_trim tests_hidden/expected.txt)
  if [ "$answer" = "$expected" ]; then
    body="$body$(expect_ok tests_hidden.expected ok 'matches hidden value')"
  else
    body="$body$(expect_ok tests_hidden.expected bad 'matches hidden value')"
  fi
fi

printf '<?xml version="1.0"?><testsuites><testsuite name="check">%s</testsuite></testsuites>' "$body" > "$results"
if [ "$answer" = "42" ] && { [ ! -f tests_hidden/expected.txt ] || [ "$answer" = "$expected" ]; }; then
  exit 0
fi
exit 1

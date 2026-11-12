// Fixture "lesson" tests for the TestRunner contract: plain node, no pytest needed.
// Usage: node check.js {results}. Reads the learner's answer.txt, writes JUnit XML.
const fs = require("node:fs");
const results = process.argv[2];
const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8").trim() : null);
const answer = read("answer.txt");
const cases = [
  { classname: "visible.check", name: "answer is a number", ok: /^\d+$/.test(answer ?? "") },
  { classname: "visible.check", name: "answer is 42", ok: answer === "42" },
];
const hidden = read("tests_hidden/expected.txt");
if (hidden !== null) {
  cases.push({
    classname: "tests_hidden.expected",
    name: "matches hidden value",
    ok: answer === hidden,
  });
}
const body = cases
  .map((c) =>
    c.ok
      ? `<testcase classname="${c.classname}" name="${c.name}" time="0.001"/>`
      : `<testcase classname="${c.classname}" name="${c.name}" time="0.001"><failure message="expected a different answer"/></testcase>`,
  )
  .join("");
fs.writeFileSync(
  results,
  `<?xml version="1.0"?><testsuites><testsuite name="check" tests="${cases.length}">${body}</testsuite></testsuites>`,
);
// Same file via the env var, so a contract test can prove both names point at one path.
if (process.env.QUESTIFY_RESULTS !== results) process.exit(9);
process.exit(cases.every((c) => c.ok) ? 0 : 1);

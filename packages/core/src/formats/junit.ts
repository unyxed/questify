import { XMLParser, XMLValidator } from "fast-xml-parser";
import { MESSAGE_MAX_CHARS, type ParsedCase, type TestOutcome } from "../domain/test-report";

export type JunitResult =
  | { readonly ok: true; readonly cases: readonly ParsedCase[]; readonly truncated: boolean }
  | { readonly ok: false; readonly error: string };

type Node = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  // Keep every value a string: a test named "0012" must not become the number 12.
  parseAttributeValue: false,
  parseTagValue: false,
  trimValues: true,
  processEntities: true,
  isArray: (name) => name === "testsuite" || name === "testsuites" || name === "testcase",
});

const asNode = (v: unknown): Node | null =>
  typeof v === "object" && v !== null ? (v as Node) : null;
const attr = (n: Node, name: string): string => {
  const v = n[`@_${name}`];
  return typeof v === "string" ? v : "";
};

/** The text of a `<failure>`-like child: its `message` attribute plus its body. */
function describe(child: unknown): string {
  const first = Array.isArray(child) ? (child[0] as unknown) : child;
  if (typeof first === "string") return first;
  const n = asNode(first);
  if (n === null) return "";
  const message = attr(n, "message");
  const body = typeof n["#text"] === "string" ? n["#text"] : "";
  if (message !== "" && body !== "" && !body.startsWith(message)) return `${message}\n${body}`;
  return message !== "" ? message : body;
}

function outcomeOf(n: Node): { outcome: TestOutcome; message: string } {
  if (n["error"] !== undefined) return { outcome: "error", message: describe(n["error"]) };
  if (n["failure"] !== undefined) return { outcome: "failed", message: describe(n["failure"]) };
  if (n["skipped"] !== undefined) return { outcome: "skipped", message: describe(n["skipped"]) };
  return { outcome: "passed", message: "" };
}

function collect(node: unknown, out: ParsedCase[], state: { cut: boolean }): void {
  const n = asNode(node);
  if (n === null) return;
  for (const key of ["testsuites", "testsuite"]) {
    for (const child of (n[key] as unknown[] | undefined) ?? []) collect(child, out, state);
  }
  for (const raw of (n["testcase"] as unknown[] | undefined) ?? []) {
    const tc = asNode(raw) ?? {};
    const { outcome, message } = outcomeOf(tc);
    const cut = message.length > MESSAGE_MAX_CHARS;
    if (cut) state.cut = true;
    const seconds = Number.parseFloat(attr(tc, "time"));
    out.push({
      classname: attr(tc, "classname"),
      name: attr(tc, "name"),
      file: attr(tc, "file"),
      outcome,
      message: cut ? message.slice(0, MESSAGE_MAX_CHARS) : message,
      durationMs: Number.isFinite(seconds) && seconds >= 0 ? Math.round(seconds * 1000) : 0,
    });
  }
}

/**
 * Parses JUnit XML (pytest, ctest, nextest, gotestsum, vitest shapes) into test cases. Accepts a
 * `<testsuites>` or a bare `<testsuite>` root, nested suites, `failure`/`error`/`skipped` children,
 * CDATA and entities. Malformed XML, or a root that is neither, is reported, never thrown.
 */
export function parseJunit(xml: string): JunitResult {
  // The parser alone is lenient about unclosed tags, so check the syntax first. This is the
  // validator bundled with the parser: it is marked deprecated in favour of `fast-xml-validator`,
  // but that package needs Node's `Buffer` when it loads and blanks the app window (a webview has
  // none). apps/desktop/src/core-in-webview.test.ts loads core without `Buffer` to keep it that way.
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  const valid = XMLValidator.validate(xml);
  if (valid !== true) return { ok: false, error: valid.err.msg };
  let tree: Node;
  try {
    tree = parser.parse(xml) as Node;
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "unreadable XML" };
  }
  if (tree["testsuites"] === undefined && tree["testsuite"] === undefined) {
    return { ok: false, error: "no <testsuite> or <testsuites> element" };
  }
  const cases: ParsedCase[] = [];
  const state = { cut: false };
  collect(tree, cases, state);
  return { ok: true, cases, truncated: state.cut };
}

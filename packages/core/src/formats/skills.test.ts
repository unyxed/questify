import { describe, expect, it } from "vitest";
import { parseSkillsFile } from "./skills";

const skill = `
[[skills]]
id = "python.lists.copying"
title = "Copy a list instead of mutating it"
domain = "python"
parents = []
description = "Return new lists without changing the caller's data."
target_xp = 60
`;
const base = `format_version = 1\n${skill}`;

function errorsOf(text: string): string {
  const r = parseSkillsFile(text);
  if (r.ok) throw new Error("expected skills.toml to be rejected");
  return r.errors.join("\n");
}

describe("parseSkillsFile", () => {
  it("accepts skills with parents", () => {
    const r = parseSkillsFile(`${base}
[[skills]]
id = "python.lists.slicing"
title = "Slice lists"
domain = "python"
parents = ["python.lists.copying"]
target_xp = 120
`);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.skills).toHaveLength(2);
    expect(r.value.skills[1]?.parents).toEqual(["python.lists.copying"]);
    expect(r.value.skills[1]?.description).toBe("");
  });

  it("accepts a file with no skills", () => {
    expect(parseSkillsFile("format_version = 1").ok).toBe(true);
  });

  it.each([
    ["an uppercase id", base.replace('"python.lists.copying"', '"Python.Lists"'), "skills.0.id"],
    ["a missing title", base.replace(/title = .*\n/, ""), "skills.0.title"],
    ["a missing domain", base.replace('domain = "python"\n', ""), "skills.0.domain"],
    ["zero target_xp", base.replace("target_xp = 60", "target_xp = 0"), "skills.0.target_xp"],
    [
      "a parent that is not a skill id",
      base.replace("parents = []", 'parents = ["Not Valid"]'),
      "skills.0.parents.0",
    ],
    [
      "a skill that is its own parent",
      base.replace("parents = []", 'parents = ["python.lists.copying"]'),
      "skills.0.parents",
    ],
    [
      "format_version 2",
      base.replace("format_version = 1", "format_version = 2"),
      "format_version",
    ],
    ["an unknown key", base.replace("target_xp = 60", 'target_xp = 60\ncolour = "red"'), "colour"],
  ])("rejects %s", (_name, text, where) => {
    expect(errorsOf(text)).toContain(where);
  });

  it("explains invalid TOML in plain words", () => {
    expect(errorsOf("[[skills]\nid =")).toMatch(/not valid TOML/i);
  });
});

import { describe, expect, it } from "vitest";
import { QuestFiles } from "./quest-files";
import { makeKit, manualTimers } from "./quest-test-kit";

async function setup(autosaveMs = 600) {
  const kit = makeKit();
  await kit.session.open(kit.ref);
  const timers = manualTimers();
  const files = new QuestFiles({
    session: kit.session,
    ref: kit.ref,
    paths: ["x.py"],
    timers,
    autosaveMs,
  });
  await files.load();
  const key = kit.session.keyOf(kit.ref);
  const disk = () => kit.workspace.files(key)?.get("x.py");
  const flush = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };
  return { kit, files, timers, disk, flush, key };
}

describe("QuestFiles", () => {
  it("loads the edit files from the workspace", async () => {
    const { files } = await setup();
    expect(files.state.get("x.py")).toEqual({
      text: "STARTER",
      saved: "STARTER",
      conflict: null,
      error: null,
    });
  });

  it("saves after a pause in typing, once, with the latest text", async () => {
    const { files, timers, disk, flush } = await setup();
    files.edit("x.py", "a");
    timers.advance(300);
    files.edit("x.py", "ab"); // typing again restarts the wait
    timers.advance(300);
    expect(disk()).toBe("STARTER");
    timers.advance(300);
    await flush();
    expect(disk()).toBe("ab");
    expect(files.state.get("x.py")?.saved).toBe("ab");
  });

  it("saveAll writes unsaved edits right away (a run always tests what is on disk)", async () => {
    const { files, timers, disk } = await setup();
    files.edit("x.py", "typed just now");
    await files.saveAll();
    expect(disk()).toBe("typed just now");
    expect(timers.waiting).toBe(0);
  });

  it("ignores the echo of its own save", async () => {
    const { files, disk, flush } = await setup();
    files.edit("x.py", "mine");
    await files.saveAll();
    files.edit("x.py", "mine and more"); // typed after the save started
    await files.onChanged("x.py"); // the watcher reports our write
    await flush();
    expect(files.state.get("x.py")).toMatchObject({ text: "mine and more", conflict: null });
    expect(disk()).toBe("mine");
  });

  it("adopts an edit made in Zed when the buffer is clean", async () => {
    const { files, kit, key } = await setup();
    kit.workspace.editExternally(key, "x.py", "from zed");
    await files.onChanged("x.py");
    expect(files.state.get("x.py")).toMatchObject({ text: "from zed", saved: "from zed" });
  });

  it("never overwrites unsaved edits with a Zed edit: it waits as a conflict", async () => {
    const { files, kit, timers, disk, key } = await setup();
    files.edit("x.py", "my unsaved work");
    kit.workspace.editExternally(key, "x.py", "from zed");
    await files.onChanged("x.py");
    expect(files.state.get("x.py")).toMatchObject({
      text: "my unsaved work",
      conflict: "from zed",
    });
    // No autosave may clobber the conflicting disk version while the learner has not chosen.
    timers.advance(5000);
    await Promise.resolve();
    expect(disk()).toBe("from zed");
  });

  it("conflict: taking the disk version replaces the buffer", async () => {
    const { files, kit, key } = await setup();
    files.edit("x.py", "mine");
    kit.workspace.editExternally(key, "x.py", "theirs");
    await files.onChanged("x.py");
    files.resolveConflict("x.py", "disk");
    expect(files.state.get("x.py")).toMatchObject({
      text: "theirs",
      saved: "theirs",
      conflict: null,
    });
  });

  it("conflict: keeping my text saves it over the disk version", async () => {
    const { files, kit, disk, flush, key } = await setup();
    files.edit("x.py", "mine");
    kit.workspace.editExternally(key, "x.py", "theirs");
    await files.onChanged("x.py");
    files.resolveConflict("x.py", "keep");
    await flush();
    expect(files.state.get("x.py")?.conflict).toBeNull();
    expect(disk()).toBe("mine");
  });

  it("reports a failed save and keeps the text so nothing is lost", async () => {
    const { kit, files } = await setup();
    kit.workspace.write = () => Promise.reject(new Error("disk full"));
    files.edit("x.py", "precious");
    await files.saveAll();
    expect(files.state.get("x.py")).toMatchObject({
      text: "precious",
      saved: "STARTER",
      error: "disk full",
    });
  });

  it("dispose cancels pending saves and stops notifying", async () => {
    const { files, timers } = await setup();
    let calls = 0;
    files.subscribe(() => void (calls += 1));
    files.edit("x.py", "x");
    files.dispose();
    expect(timers.waiting).toBe(0);
    const before = calls;
    await files.onChanged("x.py");
    expect(calls).toBe(before);
  });

  it("closing the lesson writes what was typed in the last moments instead of dropping it", async () => {
    const { files, disk, flush } = await setup();
    files.edit("x.py", "typed a moment before leaving");
    files.dispose();
    await flush();
    expect(disk()).toBe("typed a moment before leaving");
  });

  it("saveAll reports a conflicting file and does not write over the outside edit", async () => {
    const { files, kit, key, disk } = await setup();
    files.edit("x.py", "mine");
    kit.workspace.editExternally(key, "x.py", "theirs");
    await files.onChanged("x.py");
    expect(await files.saveAll()).toEqual(["x.py"]);
    expect(disk()).toBe("theirs");
  });

  it("a conflict goes away by itself when the disk returns to the version we know", async () => {
    const { files, kit, key } = await setup();
    files.edit("x.py", "mine");
    kit.workspace.editExternally(key, "x.py", "theirs");
    await files.onChanged("x.py");
    expect(files.state.get("x.py")?.conflict).toBe("theirs");
    kit.workspace.editExternally(key, "x.py", "STARTER"); // Zed undid its edit
    await files.onChanged("x.py");
    expect(files.state.get("x.py")?.conflict).toBeNull();
    expect(files.state.get("x.py")?.text).toBe("mine");
  });

  it("the late echo of an earlier save never replaces newer text", async () => {
    const { files, kit, key, flush } = await setup();
    files.edit("x.py", "a");
    await files.saveAll();
    files.edit("x.py", "ab");
    await files.saveAll();
    // The watcher reports the first write after the second one is already the latest.
    kit.workspace.editExternally(key, "x.py", "a");
    await files.onChanged("x.py");
    await flush();
    expect(files.state.get("x.py")).toMatchObject({ text: "ab", saved: "ab", conflict: null });
  });

  it("writes land in the order they were made, one at a time", async () => {
    const { files, kit, disk } = await setup();
    const order: string[] = [];
    const realWrite = kit.workspace.write.bind(kit.workspace);
    let release: () => void = () => undefined;
    let first = true;
    kit.workspace.write = async (key, path, text) => {
      order.push(`start ${text}`);
      if (first) {
        first = false;
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      }
      await realWrite(key, path, text);
      order.push(`end ${text}`);
    };
    files.edit("x.py", "one");
    const a = files.saveAll();
    for (let i = 0; i < 5; i++) await Promise.resolve();
    files.edit("x.py", "two");
    const b = files.saveAll();
    for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(order).toEqual(["start one"]); // "two" waits for "one" to finish
    release();
    await Promise.all([a, b]);
    expect(order).toEqual(["start one", "end one", "start two", "end two"]);
    expect(disk()).toBe("two");
  });
});

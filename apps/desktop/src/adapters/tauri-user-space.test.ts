import { domain } from "@questify/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]): unknown => invoke(...args),
}));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

import { createTauriUserSpace } from "./tauri-user-space";

beforeEach(() => {
  invoke.mockReset();
});

describe("TauriUserSpace.readAsset", () => {
  it("asks the host for the theme and file and returns the bytes", async () => {
    invoke.mockResolvedValue(new Uint8Array([1, 2, 3]).buffer);
    const bytes = await createTauriUserSpace().readAsset("fox", "fox.png");
    expect(invoke).toHaveBeenCalledWith("userspace_read_asset", { theme: "fox", file: "fox.png" });
    expect(bytes).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("accepts a Uint8Array or a plain number array too", async () => {
    invoke.mockResolvedValueOnce(new Uint8Array([4, 5]));
    expect(await createTauriUserSpace().readAsset("t", "a.png")).toEqual(new Uint8Array([4, 5]));
    invoke.mockResolvedValueOnce([6, 7]);
    expect(await createTauriUserSpace().readAsset("t", "a.png")).toEqual(new Uint8Array([6, 7]));
  });

  it("an empty body means the file is missing", async () => {
    invoke.mockResolvedValue(new ArrayBuffer(0));
    expect(await createTauriUserSpace().readAsset("t", "gone.png")).toBeNull();
  });

  it.each(["bad-name", "too-large", "too-many-files", "wrong-type", "too-big-dimensions"] as const)(
    "maps the host refusal code %s to ThemeAssetRefusedError",
    async (reason) => {
      invoke.mockRejectedValue(`asset-refused:${reason}:some plain text`);
      const failure: unknown = await createTauriUserSpace()
        .readAsset("t", "a.png")
        .catch((e: unknown) => e);
      expect(failure).toBeInstanceOf(domain.ThemeAssetRefusedError);
      expect((failure as domain.ThemeAssetRefusedError).reason).toBe(reason);
      expect((failure as domain.ThemeAssetRefusedError).file).toBe("a.png");
    },
  );

  it("rethrows a failure it does not recognise, including an unknown reason code", async () => {
    invoke.mockRejectedValueOnce("asset-refused:made-up:text");
    await expect(createTauriUserSpace().readAsset("t", "a.png")).rejects.toBe(
      "asset-refused:made-up:text",
    );
    invoke.mockRejectedValue("asset must not be a link");
    await expect(createTauriUserSpace().readAsset("t", "a.png")).rejects.toBe(
      "asset must not be a link",
    );
  });
});

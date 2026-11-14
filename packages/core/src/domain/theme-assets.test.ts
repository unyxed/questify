import { describe, expect, it } from "vitest";
import { asciiBytes, jpegBytes, pngBytes, webpBytes } from "../testing/image-fixtures";
import {
  sniffImage,
  themeAssetNameProblem,
  themeAssetRefusal,
  themeFolderNameProblem,
} from "./theme-assets";

describe("theme asset names", () => {
  it("accepts plain names with an allowed extension", () => {
    for (const n of ["a.png", "Portrait_1.JPEG", "bg-2.webp", "x.y.jpg"]) {
      expect(themeAssetNameProblem(n), n).toBeNull();
    }
  });

  it("refuses everything else", () => {
    const bad = ["", "../a.png", "a/b.png", "a\\b.png", "C:a.png", "con.png", "LPT3.webp", "a.gif"];
    for (const n of [...bad, "a..b.png", "a.png "]) {
      expect(themeAssetNameProblem(n), n).not.toBeNull();
    }
  });

  it("applies plain-name rules to theme folders", () => {
    expect(themeFolderNameProblem("default-dark")).toBeNull();
    for (const n of ["..", "a/b", "aux", ".hidden", "a\\b"]) {
      expect(themeFolderNameProblem(n), n).not.toBeNull();
    }
  });
});

describe("sniffImage and themeAssetRefusal", () => {
  const check = (file: string, bytes: Uint8Array, fileCount = 1) =>
    themeAssetRefusal({ file, bytes, fileCount });

  it("reads type and size from png, jpeg and webp headers", () => {
    expect(sniffImage(pngBytes(10, 20))).toEqual({ type: "png", width: 10, height: 20 });
    expect(sniffImage(jpegBytes(30, 40))).toEqual({ type: "jpeg", width: 30, height: 40 });
    expect(sniffImage(webpBytes(50, 60))).toEqual({ type: "webp", width: 50, height: 60 });
  });

  it("refuses by magic bytes, and when they do not match the extension family", () => {
    expect(check("a.png", new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]))).toBe("wrong-type");
    expect(check("a.png", asciiBytes("<svg></svg>"))).toBe("wrong-type");
    expect(check("a.png", jpegBytes(5, 5))).toBe("wrong-type");
    expect(check("a.jpg", pngBytes(5, 5))).toBe("wrong-type");
    expect(check("a.jpeg", jpegBytes(5, 5))).toBeNull();
    expect(check("a.WEBP", webpBytes(5, 5))).toBeNull();
  });

  it("applies the size, count and dimension caps", () => {
    const mb2 = 2 * 1024 * 1024;
    expect(check("a.png", pngBytes(4096, 4096), 16)).toBeNull();
    expect(check("a.png", pngBytes(4097, 10))).toBe("too-big-dimensions");
    expect(check("a.webp", webpBytes(10, 4097))).toBe("too-big-dimensions");
    expect(check("a.png", pngBytes(1, 1), 17)).toBe("too-many-files");
    expect(check("a.png", pngBytes(1, 1, mb2 + 1))).toBe("too-large");
    expect(check("a.png", pngBytes(1, 1, mb2))).toBeNull();
  });
});

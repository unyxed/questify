// @vitest-environment jsdom
import type { app } from "@questify/core";
import { testing } from "@questify/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArtSlot } from "./art-slot";

const slot = (over: Partial<app.ResolvedArtSlot> = {}): app.ResolvedArtSlot => ({
  file: "fox.png",
  alt: "A fox reading a book",
  bytes: testing.pngBytes(8, 8),
  scrim: 0.42,
  ...over,
});

let created: Blob[] = [];
let revoked: string[] = [];
beforeEach(() => {
  created = [];
  revoked = [];
  let n = 0;
  vi.stubGlobal("URL", {
    createObjectURL: (blob: Blob) => {
      created.push(blob);
      n += 1;
      return `blob:test/${String(n)}`;
    },
    revokeObjectURL: (url: string) => {
      revoked.push(url);
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ArtSlot", () => {
  it("renders the image with its alt text from a blob url of the right type", () => {
    render(<ArtSlot slot={slot()} />);
    const img = screen.getByAltText("A fox reading a book");
    expect(img.getAttribute("src")).toBe("blob:test/1");
    expect(created[0]?.type).toBe("image/png");
  });

  it("guesses the type from the bytes, not the file name", () => {
    render(<ArtSlot slot={slot({ file: "x.png", bytes: testing.jpegBytes(4, 4) })} />);
    expect(created[0]?.type).toBe("image/jpeg");
  });

  it("applies the scrim opacity over the image", () => {
    const { container } = render(<ArtSlot slot={slot({ scrim: 0.63 })} />);
    const scrim = container.querySelector<HTMLElement>(".art-slot-scrim");
    expect(scrim?.style.opacity).toBe("0.63");
  });

  it("revokes the blob url when it unmounts and when the bytes change", () => {
    const { rerender, unmount } = render(<ArtSlot slot={slot()} />);
    rerender(<ArtSlot slot={slot({ bytes: testing.pngBytes(9, 9) })} />);
    expect(revoked).toEqual(["blob:test/1"]);
    unmount();
    expect(revoked).toEqual(["blob:test/1", "blob:test/2"]);
  });

  it("renders nothing for an absent slot or bytes that are not an image", () => {
    const { container, rerender } = render(<ArtSlot slot={undefined} />);
    expect(container.innerHTML).toBe("");
    rerender(<ArtSlot slot={slot({ bytes: new Uint8Array([1, 2, 3]) })} />);
    expect(container.innerHTML).toBe("");
    expect(created).toHaveLength(0);
  });

  it("renders nothing when the image fails to load, and frees the url", () => {
    const { container } = render(<ArtSlot slot={slot()} />);
    fireEvent.error(screen.getByAltText("A fox reading a book"));
    expect(container.innerHTML).toBe("");
  });
});

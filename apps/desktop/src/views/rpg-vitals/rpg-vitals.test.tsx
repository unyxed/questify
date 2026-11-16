// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { RpgVitals } from "./rpg-vitals";

afterEach(cleanup);

describe("RpgVitals", () => {
  it("renders the energy and focus bars with labels and percentages", () => {
    const { container } = render(<RpgVitals vitals={{ energy: 50, focus: 60 }} />);

    expect(screen.getByText("Energy")).toBeTruthy();
    expect(screen.getByText("50%")).toBeTruthy();

    expect(screen.getByText("Focus")).toBeTruthy();
    expect(screen.getByText("60%")).toBeTruthy();

    const fills = container.querySelectorAll(".rpg-vital-fill");
    expect(fills.length).toBe(2);
    expect(fills[0]?.getAttribute("style")).toContain("width: 50%");
  });

  it("shows an empty bar at 0 instead of clamping to a floor", () => {
    const { container } = render(<RpgVitals vitals={{ energy: 0, focus: 0 }} />);
    expect(screen.getAllByText("0%")).toHaveLength(2);
    expect(container.querySelectorAll(".rpg-vital-fill")[1]?.getAttribute("style")).toContain(
      "width: 0%",
    );
  });
});

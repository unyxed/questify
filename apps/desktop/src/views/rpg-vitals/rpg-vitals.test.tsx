// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { RpgVitals } from "./rpg-vitals";

afterEach(cleanup);

describe("RpgVitals", () => {
  it("renders energy, focus, and motivation bars with labels and percentages", () => {
    const { container } = render(<RpgVitals vitals={{ hp: 85, focus: 60, motivation: 75 }} />);

    expect(screen.getByText("Energy")).toBeTruthy();
    expect(screen.getByText("85%")).toBeTruthy();

    expect(screen.getByText("Focus")).toBeTruthy();
    expect(screen.getByText("60%")).toBeTruthy();

    expect(screen.getByText("Motivation")).toBeTruthy();
    expect(screen.getByText("75%")).toBeTruthy();

    const fills = container.querySelectorAll(".rpg-vital-fill");
    expect(fills.length).toBe(3);
    expect(fills[0]?.getAttribute("style")).toContain("width: 85%");
  });
});

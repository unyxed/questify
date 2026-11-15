// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { RadarChart } from "./radar-chart";

afterEach(cleanup);

describe("RadarChart View", () => {
  const sampleStats = [
    { key: "intel", label: "Intel", value: 120, maxValue: 200 },
    { key: "craft", label: "Craft", value: 80, maxValue: 100 },
    { key: "psyche", label: "Psyche", value: 50, maxValue: 100 },
    { key: "physical", label: "Physical", value: 90, maxValue: 100 },
    { key: "core", label: "Core", value: 30, maxValue: 50 },
    { key: "spiritual", label: "Spiritual", value: 40, maxValue: 100 },
  ];

  it("renders SVG with concentric rings, spokes, data polygon, and axis labels", () => {
    const { container } = render(<RadarChart stats={sampleStats} size={280} />);
    const svg = container.querySelector("svg");
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute("viewBox")).toBe("0 0 280 280");

    // 5 web rings
    const rings = container.querySelectorAll(".radar-web-ring");
    expect(rings.length).toBe(5);

    // 6 spokes
    const spokes = container.querySelectorAll(".radar-spoke");
    expect(spokes.length).toBe(6);

    // 1 data polygon
    const polygon = container.querySelector(".radar-data-polygon");
    expect(polygon).toBeTruthy();
    expect(polygon?.getAttribute("points")).toContain(",");

    // 6 vertices
    const vertices = container.querySelectorAll(".radar-vertex");
    expect(vertices.length).toBe(6);

    // Tags
    expect(screen.getByText("Intel:")).toBeTruthy();
    expect(screen.getByText("120")).toBeTruthy();
  });
});

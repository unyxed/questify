import { domain } from "@questify/core";
import { useMemo } from "react";
import "./radar-chart.css";

export interface RadarChartProps {
  readonly stats: readonly domain.RadarAxisInput[];
  readonly size?: number;
  readonly showTags?: boolean;
}

export function RadarChart(props: RadarChartProps) {
  const { stats, size = 260, showTags = true } = props;

  const model = useMemo(() => {
    // Normalized: the best attribute reaches the outer ring and the rest show their share, so the
    // polygon says something about the profile instead of every axis reading the same fraction.
    return domain.computeRadarChart(stats, {
      size,
      rings: 5,
      labelOffset: 20,
      normalize: true,
    });
  }, [stats, size]);

  return (
    <div className="radar-chart-container" aria-label="Attribute profile">
      <svg
        className="radar-svg"
        width={model.size}
        height={model.size}
        viewBox={`0 0 ${String(model.size)} ${String(model.size)}`}
        role="img"
        aria-label={model.axes
          .map((axis) => `${axis.label} ${String(axis.value)} of ${String(axis.maxValue)}`)
          .join(", ")}
      >
        {/* Concentric Spider Web Rings */}
        {model.webRings.map((ring, index) => (
          <polygon
            key={`ring-${String(index)}`}
            points={ring.polygonPointsString}
            className="radar-web-ring"
            data-outer={index === model.webRings.length - 1 ? "true" : "false"}
          />
        ))}

        {/* Radial Spokes */}
        {model.axes.map((axis) => (
          <line
            key={`spoke-${axis.key}`}
            x1={model.center.x}
            y1={model.center.y}
            x2={axis.axisEndpoint.x}
            y2={axis.axisEndpoint.y}
            className="radar-spoke"
          />
        ))}

        {/* Data Polygon Fill */}
        <polygon points={model.dataPolygonPointsString} className="radar-data-polygon" />

        {/* Vertices */}
        {model.axes.map((axis) => (
          <circle
            key={`vertex-${axis.key}`}
            cx={axis.dataPoint.x}
            cy={axis.dataPoint.y}
            r={3.5}
            className="radar-vertex"
          >
            <title>{`${axis.label}: ${String(axis.value)} of ${String(axis.maxValue)}`}</title>
          </circle>
        ))}

        {/* Axis Labels */}
        {model.axes.map((axis) => (
          <text
            key={`label-${axis.key}`}
            x={axis.labelPoint.x}
            y={axis.labelPoint.y}
            className="radar-axis-label"
          >
            {axis.label}
          </text>
        ))}
      </svg>

      {showTags ? (
        <div className="radar-stat-tags">
          {stats.map((s) => (
            <span key={s.key} className="radar-stat-tag">
              {s.label}: <strong>{String(s.value)}</strong>
            </span>
          ))}
        </div>
      ) : null}

      <p className="radar-note">Shape is relative to your strongest attribute.</p>
    </div>
  );
}

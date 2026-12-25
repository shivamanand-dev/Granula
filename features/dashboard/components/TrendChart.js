"use client";
import { useState } from "react";
import { formatINR } from "../utils/analytics";

const metrics = [
  { id: "views", label: "Views" },
  { id: "paid_unlocks", label: "Paid unlocks" },
  { id: "earnings_minor", label: "Earnings" },
];
function valueLabel(metric, value) {
  return metric === "earnings_minor"
    ? formatINR(value)
    : new Intl.NumberFormat("en-IN").format(value);
}

export default function TrendChart({
  daily,
  initialMetric = "views",
  fixed = false,
}) {
  const [metric, setMetric] = useState(initialMetric);
  const [focused, setFocused] = useState(null);
  const points = daily.map((day, index) => ({
    ...day,
    x: daily.length === 1 ? 50 : 5 + (index * 90) / (daily.length - 1),
  }));
  const actualMax = Math.max(0, ...points.map((point) => point[metric]));
  const max = Math.max(1, actualMax);
  const coordinates = points
    .map((point) => `${point.x},${80 - (point[metric] / max) * 68}`)
    .join(" ");
  const selected = focused !== null ? points[focused] : null;
  return (
    <section className="dash-panel dash-chart-panel">
      <div className="dash-panel-header">
        <div>
          <span className="dash-kicker">YOUR ACTIVITY</span>
          <h2>{fixed ? "Earnings over time" : "Performance over time"}</h2>
          <p>Daily activity for the selected period.</p>
        </div>
        {!fixed && (
          <div
            className="dash-chart-tabs"
            role="group"
            aria-label="Chart metric"
          >
            {metrics.map((item) => (
              <button
                type="button"
                aria-pressed={metric === item.id}
                key={item.id}
                onClick={() => {
                  setMetric(item.id);
                  setFocused(null);
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {points.length > 0 && actualMax === 0 && (
        <p className="dash-zero-note">
          No {metrics.find((item) => item.id === metric).label.toLowerCase()}{" "}
          recorded for this period.
        </p>
      )}
      {!points.length ? (
        <div className="dash-chart-empty">
          No daily activity is available for this period.
        </div>
      ) : (
        <div className="dash-chart-wrap">
          <div className="dash-chart-axis" aria-hidden="true">
            <span>{valueLabel(metric, actualMax)}</span>
            <span>{valueLabel(metric, 0)}</span>
          </div>
          <svg
            className="dash-chart"
            viewBox="0 0 100 90"
            preserveAspectRatio="none"
            role="img"
            aria-label={`${metrics.find((item) => item.id === metric).label} by day. Expand the data table for exact values.`}
          >
            {[12, 29, 46, 63, 80].map((y) => (
              <line
                key={y}
                x1="5"
                x2="95"
                y1={y}
                y2={y}
                className="dash-chart-grid"
              />
            ))}
            {metric !== "paid_unlocks" && points.length > 1 && (
              <polyline points={coordinates} className="dash-chart-line" />
            )}
            {points.map((point, index) =>
              metric === "paid_unlocks" ? (
                <rect
                  key={point.date}
                  x={point.x - Math.min(2, 35 / points.length)}
                  y={80 - (point[metric] / max) * 68}
                  width={Math.min(4, 70 / points.length)}
                  height={Math.max(0.5, (point[metric] / max) * 68)}
                  className="dash-chart-bar"
                  tabIndex="0"
                  aria-label={`${point.date}: ${valueLabel(metric, point[metric])}`}
                  onFocus={() => setFocused(index)}
                  onBlur={() => setFocused(null)}
                  onMouseEnter={() => setFocused(index)}
                  onMouseLeave={() => setFocused(null)}
                >
                  <title>
                    {point.date}: {valueLabel(metric, point[metric])}
                  </title>
                </rect>
              ) : (
                <circle
                  key={point.date}
                  cx={point.x}
                  cy={80 - (point[metric] / max) * 68}
                  r={points.length > 30 ? 0.7 : 1.1}
                  className="dash-chart-point"
                  tabIndex="0"
                  aria-label={`${point.date}: ${valueLabel(metric, point[metric])}`}
                  onFocus={() => setFocused(index)}
                  onBlur={() => setFocused(null)}
                  onMouseEnter={() => setFocused(index)}
                  onMouseLeave={() => setFocused(null)}
                >
                  <title>
                    {point.date}: {valueLabel(metric, point[metric])}
                  </title>
                </circle>
              ),
            )}
          </svg>
          <div className="dash-chart-dates">
            <span>{points[0].date}</span>
            <span>{points[points.length - 1].date}</span>
          </div>
          <div className="dash-chart-tooltip" aria-live="polite">
            {selected
              ? `${selected.date} · ${valueLabel(metric, selected[metric])}`
              : "Hover or focus a point for its exact value"}
          </div>
        </div>
      )}
      <details className="dash-data-details">
        <summary>View daily data table</summary>
        <div className="dash-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Views</th>
                <th>Paid unlocks</th>
                <th>Earnings</th>
              </tr>
            </thead>
            <tbody>
              {daily.map((day) => (
                <tr key={day.date}>
                  <td>{day.date}</td>
                  <td>{day.views}</td>
                  <td>{day.paid_unlocks}</td>
                  <td>{formatINR(day.earnings_minor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

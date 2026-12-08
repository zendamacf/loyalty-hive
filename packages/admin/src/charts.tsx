import { useState } from "react";

/**
 * Small charts drawn with HTML and CSS. Each column has its value in its
 * accessible name, so keyboard and screen reader users get it too.
 */

export function formatCount(value: number): string {
  return value.toLocaleString();
}

/** A share as a whole percent, or a dash when there is nothing to divide by. */
export function formatPercent(part: number, whole: number): string {
  return whole === 0 ? "—" : `${Math.round((part / whole) * 100)}%`;
}

/** 0 to 1, for a bar size. */
function ratio(part: number, whole: number): number {
  return whole <= 0 ? 0 : Math.min(1, Math.max(0, part / whole));
}

/** Whole-number axis ticks from 0, about four steps, with a round step. */
export function axisTicks(max: number): number[] {
  const rough = Math.max(max, 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const multiple = [1, 2, 5].find((m) => m * power >= rough) ?? 10;
  const step = Math.max(1, multiple * power);
  const top = step * Math.ceil(Math.max(max, 1) / step);
  const ticks: number[] = [];
  for (let tick = 0; tick <= top; tick += step) ticks.push(tick);
  return ticks;
}

export type ColumnDatum = {
  key: string;
  /** Short label under the column. */
  label: string;
  value: number;
};

/**
 * One series over time. The newest column has its value on the cap; hover or
 * focus a column for its value.
 */
export function ColumnChart({
  title,
  data,
  unit,
}: {
  title: string;
  data: ColumnDatum[];
  /** Plural noun for the tooltip, like "signups". */
  unit: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const ticks = axisTicks(Math.max(0, ...data.map((d) => d.value)));
  const top = ticks.at(-1) ?? 1;
  const last = data.length - 1;

  return (
    <figure className="chart-card">
      <figcaption>{title}</figcaption>
      <div className="column-plot" onPointerLeave={() => setActive(null)}>
        {ticks.map((tick) => (
          <div
            key={tick}
            className={tick === 0 ? "gridline baseline" : "gridline"}
            style={{ bottom: `${(tick / top) * 100}%` }}
          >
            <span className="tick">{formatCount(tick)}</span>
          </div>
        ))}
        <div className="columns">
          {data.map((datum, index) => {
            const height = `${ratio(datum.value, top) * 100}%`;
            const isActive = active === index;
            return (
              <button
                key={datum.key}
                type="button"
                className="column-slot"
                aria-label={`${datum.label}: ${formatCount(datum.value)} ${unit}`}
                onPointerEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
              >
                <span
                  className={isActive ? "column active" : "column"}
                  style={{ height }}
                />
                {isActive ? (
                  <span
                    className="chart-tooltip"
                    style={{ bottom: `calc(${height} + 6px)` }}
                    aria-hidden="true"
                  >
                    <strong>{formatCount(datum.value)}</strong>
                    <span>
                      {unit}, {datum.label}
                    </span>
                  </span>
                ) : (
                  index === last && (
                    <span
                      className="column-value"
                      style={{ bottom: `calc(${height} + 4px)` }}
                      aria-hidden="true"
                    >
                      {formatCount(datum.value)}
                    </span>
                  )
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div className="column-labels" aria-hidden="true">
        {data.map((datum) => (
          <span key={datum.key}>{datum.label}</span>
        ))}
      </div>
    </figure>
  );
}

/** Parts of one whole: a name, a bar on a track and the percent per row. */
export function MeterList({
  meters,
  total,
  unit,
}: {
  meters: { label: string; value: number }[];
  total: number;
  /** Plural noun for the counts, like "users". */
  unit: string;
}) {
  return (
    <ul className="meter-list">
      {meters.map((meter) => (
        <li key={meter.label}>
          <div className="meter-text">
            <span>
              {meter.label}
              <span className="meter-count">
                {formatCount(meter.value)} of {formatCount(total)} {unit}
              </span>
            </span>
            <strong>{formatPercent(meter.value, total)}</strong>
          </div>
          <div className="meter-track" aria-hidden="true">
            <div
              className="meter-fill"
              style={{ width: `${ratio(meter.value, total) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Ranked horizontal bars, largest first, with the value at each tip. */
export function RankedBars({
  items,
  unit,
}: {
  items: { key: string; label: string; value: number }[];
  /** Plural noun for each value, like "cards". */
  unit: string;
}) {
  const max = Math.max(0, ...items.map((item) => item.value));
  return (
    <ul className="ranked-bars">
      {items.map((item) => (
        <li key={item.key}>
          <span className="ranked-label">{item.label}</span>
          <span className="ranked-bar-cell">
            <span
              className="ranked-bar"
              aria-hidden="true"
              style={{
                width: `calc((100% - 4rem) * ${ratio(item.value, max)})`,
              }}
            />
            <span className="ranked-value">
              {formatCount(item.value)}
              <span className="visually-hidden"> {unit}</span>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

"use client";

import { useState } from "react";
import {
  bandPath,
  buildScales,
  dedupeByAge,
  growthInspectionAges,
  growthProjection,
  heightAlongPath,
  heightUnitLabel,
  linePath,
  nearestChartAge,
  type ChartPoint,
} from "@notch/core";
import { useI18n } from "@/lib/i18n/context";
import { useUnits } from "@/lib/units/context";

export type GrowthChartLabels = {
  title: string;
  observed: string;
  predicted: string;
  llmPredicted: string;
  /** Legend text for the reference corridor. Omitted when no band is drawn. */
  typicalBand?: string;
  ageAxis: string;
  heightAxis: string;
  /** Legend text for the shaded interval. Omitted when no model supplies one. */
  range?: string;
};

type GrowthChartProps = {
  /** Measured heights, in any order. Deduped and sorted internally. */
  observed: ChartPoint[];
  /** Keep observations on distinct calendar days even when rounded ages match. */
  preserveObservedDates?: boolean;
  projectionStart?: ChartPoint;
  predicted?: ChartPoint;
  llmPredicted?: ChartPoint | null;
  /** The model's calibrated interval at the target age, in the same unit as
   *  every other height here. Absent for models that do not report one. */
  predictedRange?: { low: number; high: number } | null;
  /**
   * The typical-range corridor from the growth reference (10th–90th
   * percentile curves for the child's sex), already clipped to the chart's age
   * span and converted to display units by the caller. Drawn under everything
   * else, so the child's line reads against it.
   */
  referenceBand?: { upper: ChartPoint[]; lower: ChartPoint[] } | null;
  /** 1 = male, 2 = female. Selects the reference growth shape, since the
   *  pubertal spurt arrives earlier for girls. */
  sex: number;
  labels: GrowthChartLabels;
};

const VIEW = { width: 560, height: 260 };
const PADDING = { top: 16, right: 20, bottom: 24, left: 42 };

/**
 * Height against age: measured points, and where the models project the child
 * will land.
 *
 * Hand-drawn SVG rather than a charting library. `react-native-svg` mirrors
 * these element names, so the mobile port reimplements the same structure
 * instead of hunting for a Recharts equivalent that does not exist. The scale
 * maths lives in lib/design/chart.ts and is shared verbatim.
 *
 * Rendered with a viewBox and no fixed width so it scales to any container,
 * which is what makes it work unchanged on a phone.
 */
export function GrowthChart({
  observed,
  preserveObservedDates = false,
  projectionStart,
  predicted,
  llmPredicted,
  predictedRange,
  referenceBand,
  sex,
  labels,
}: GrowthChartProps) {
  const { t, locale } = useI18n();
  const { units } = useUnits();
  const [activeAge, setActiveAge] = useState<number | null>(null);
  const points = preserveObservedDates
    ? [...new Map(observed.map(point => [point.ageYears, point])).values()].sort((a, b) => a.ageYears - b.ageYears)
    : dedupeByAge(observed);
  const edges: ChartPoint[] = predicted && predictedRange
    ? [
        { ageYears: predicted.ageYears, heightCm: predictedRange.low },
        { ageYears: predicted.ageYears, heightCm: predictedRange.high },
      ]
    : [];
  // The bands' extremes join the domain, or the shading clips at the axis.
  const all = [
    ...points,
    ...(projectionStart ? [projectionStart] : []),
    ...(predicted ? [predicted] : []),
    ...(llmPredicted ? [llmPredicted] : []),
    ...edges,
    ...(referenceBand ? [...referenceBand.upper, ...referenceBand.lower] : []),
  ];
  const scales = buildScales(all, { ...VIEW, padding: PADDING });

  const last = projectionStart ?? points[points.length - 1] ?? predicted ?? llmPredicted;
  const observedPath = points.length > 1 ? linePath(points, scales) : null;

  // Follows a typical growth shape between the measurement and the prediction
  // rather than a straight line. Anchored at both ends, so it cannot imply a
  // height the model did not predict. Falls back to a direct segment when the
  // reference offers no shape (both ages past the growth plateau).
  // Both edges of the interval follow the same curve as the central estimate,
  // anchored to the interval's ends instead of the point prediction.
  const curveTo = (target: ChartPoint) => {
    if (!last) return [];
    const curve = growthProjection(last, target, sex);
    return curve.length ? curve : [last, target];
  };
  const projection = predicted ? curveTo(predicted) : [];
  const rangeArea = edges.length > 0
    ? bandPath(curveTo(edges[1]), curveTo(edges[0]), scales)
    : null;

  const llmProjection = llmPredicted ? curveTo(llmPredicted) : [];
  const ages = growthInspectionAges(points, projection, llmProjection);
  const selected = activeAge != null && ages.includes(activeAge) ? activeAge : null;
  const markers = selected == null ? [] : [
    { label: labels.observed, color: "var(--color-primary-700)", height: points.find((p) => p.ageYears === selected)?.heightCm },
    { label: labels.predicted, color: "var(--color-primary-600)", height: selected === last?.ageYears ? undefined : heightAlongPath(projection, selected) },
    { label: labels.llmPredicted, color: "var(--color-accent-600)", height: selected === last?.ageYears ? undefined : heightAlongPath(llmProjection, selected) },
  ];
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const values = markers.flatMap(({ label, height }) =>
    height === undefined ? [] : [`${label} ${format.format(height)} ${heightUnitLabel(units, t)}`]);
  const readout = selected == null ? t.results.chart.inspectWeb : [t.results.atAge(selected), ...values].join(" · ");

  return (
    <figure className="m-0 flex flex-col gap-3">
      <figcaption className="flex flex-col gap-0.5">
        <span className="text-xs font-semibold tracking-wide text-text-secondary uppercase">
          {labels.title}
        </span>
        <span className="text-xs text-text-muted">
          {labels.heightAxis} · {labels.ageAxis}
        </span>
      </figcaption>

      <svg
        viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
        className="h-auto w-full overflow-visible"
        role="slider"
        tabIndex={0}
        aria-label={labels.title}
        aria-valuemin={ages[0]}
        aria-valuemax={ages[ages.length - 1]}
        aria-valuenow={selected ?? ages[0]}
        aria-valuetext={readout}
        onFocus={() => setActiveAge((age) => age ?? ages[0])}
        onBlur={() => setActiveAge(null)}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse" && !event.currentTarget.matches(":focus")) {
            setActiveAge(null);
          }
        }}
        onKeyDown={(event) => {
          const index = selected == null ? 0 : ages.indexOf(selected);
          const next = {
            ArrowLeft: index - 1, ArrowDown: index - 1,
            ArrowRight: index + 1, ArrowUp: index + 1,
            Home: 0, End: ages.length - 1,
          }[event.key];
          if (next === undefined) return;
          event.preventDefault();
          setActiveAge(ages[Math.max(0, Math.min(ages.length - 1, next))]);
        }}
      >
        {/* Draw the neutral population reference behind the grid and the
            child's violet projection so the two ranges stay distinct. */}
        {referenceBand && (
          <path
            d={bandPath(referenceBand.upper, referenceBand.lower, scales)}
            fill="var(--color-neutral-500)"
            fillOpacity={0.13}
          />
        )}

        {/* Drawn before everything so every line and marker sits on top of it. */}
        {rangeArea && (
          <path d={rangeArea} fill="var(--color-primary-500)" fillOpacity={0.12} />
        )}

        {/* Horizontal gridlines, drawn first so marks sit above them. */}
        {scales.yTicks.map((cm) => (
          <g key={`y-${cm}`}>
            <line
              x1={scales.plot.left}
              x2={scales.plot.right}
              y1={scales.y(cm)}
              y2={scales.y(cm)}
              stroke="var(--color-border)"
              strokeWidth={1}
            />
            <text
              x={scales.plot.left - 8}
              y={scales.y(cm)}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={10}
              fill="var(--color-text-muted)"
            >
              {cm}
            </text>
          </g>
        ))}

        {scales.xTicks.map((age) => (
          <text
            key={`x-${age}`}
            x={scales.x(age)}
            y={VIEW.height - 14}
            textAnchor="middle"
            fontSize={10}
            fill="var(--color-text-muted)"
          >
            {age}
          </text>
        ))}

        {/* Projection: measurement to the model's target, following a typical
            growth shape. Dashed so it reads as an estimate, not recorded data. */}
        {projection.length > 0 && <path
          d={linePath(projection, scales)}
          fill="none"
          stroke="var(--color-primary-500)"
          strokeWidth={2}
          strokeDasharray="5 4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />}

        {llmProjection.length > 0 && (
          <path
            d={linePath(llmProjection, scales)}
            fill="none"
            stroke="var(--color-accent-500)"
            strokeWidth={2}
            strokeDasharray="2 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {observedPath && (
          <path
            d={observedPath}
            fill="none"
            stroke="var(--color-primary-700)"
            strokeWidth={2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {points.map((p) => (
          <circle
            key={`o-${p.ageYears}`}
            cx={scales.x(p.ageYears)}
            cy={scales.y(p.heightCm)}
            r={4}
            fill="var(--color-primary-700)"
          />
        ))}

        {/* Predictions get a ring rather than a filled dot, so measured and
            estimated points are distinguishable without relying on colour. */}
        {predicted && <circle
          cx={scales.x(predicted.ageYears)}
          cy={scales.y(predicted.heightCm)}
          r={6}
          fill="var(--color-surface)"
          stroke="var(--color-primary-600)"
          strokeWidth={3}
        />}

        {llmPredicted && (
          <circle
            cx={scales.x(llmPredicted.ageYears)}
            cy={scales.y(llmPredicted.heightCm)}
            r={6}
            fill="var(--color-surface)"
            stroke="var(--color-accent-600)"
            strokeWidth={3}
          />
        )}
        {selected != null && (
          <g pointerEvents="none">
            <line x1={scales.x(selected)} x2={scales.x(selected)}
              y1={scales.plot.top} y2={scales.plot.bottom}
              stroke="var(--color-border-strong)" strokeDasharray="3 3" />
            {markers.map(({ label, color, height }) => height === undefined ? null : (
              <circle key={label} cx={scales.x(selected)} cy={scales.y(height)}
                r={4} fill={color} stroke="var(--color-surface)" strokeWidth={1.5} />
            ))}
          </g>
        )}
        <rect
          x={scales.plot.left} y={scales.plot.top}
          width={scales.plot.right - scales.plot.left}
          height={scales.plot.bottom - scales.plot.top}
          fill="transparent"
          className="cursor-crosshair"
          onPointerMove={(event) => {
            if (event.pointerType === "mouse") inspect(event);
          }}
          onPointerDown={inspect}
        />
      </svg>
      <p className="min-h-5 text-xs text-text-secondary">{readout}</p>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <LegendItem color="var(--color-primary-700)" label={labels.observed} />
        {predicted && <LegendItem
          color="var(--color-primary-600)"
          label={labels.predicted}
          ring
        />}
        {llmPredicted && (
          <LegendItem
            color="var(--color-accent-600)"
            label={labels.llmPredicted}
            ring
          />
        )}
        {rangeArea && labels.range && (
          <span className="flex items-center gap-1.5 text-xs text-text-secondary">
            <span
              aria-hidden="true"
              className="h-2.5 w-4 rounded-[2px]"
              style={{ background: "var(--color-primary-500)", opacity: 0.25 }}
            />
            {labels.range}
          </span>
        )}
        {referenceBand && labels.typicalBand && (
          <span className="flex items-center gap-1.5 text-xs text-text-secondary">
            <span
              aria-hidden="true"
              className="h-2.5 w-4 rounded-[2px]"
              style={{ background: "var(--color-neutral-500)", opacity: 0.3 }}
            />
            {labels.typicalBand}
          </span>
        )}
      </div>
    </figure>
  );

  function inspect(event: React.PointerEvent<SVGRectElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (bounds.width <= 0) return;
    const fraction = (event.clientX - bounds.left) / bounds.width;
    const x = scales.plot.left + fraction * (scales.plot.right - scales.plot.left);
    setActiveAge(nearestChartAge(ages, scales, x));
  }
}

function LegendItem({
  color,
  label,
  ring = false,
}: {
  color: string;
  label: string;
  ring?: boolean;
}) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-text-secondary">
      <span
        aria-hidden="true"
        className="size-2.5 rounded-full"
        style={
          ring
            ? { border: `2.5px solid ${color}`, background: "var(--color-surface)" }
            : { background: color }
        }
      />
      {label}
    </span>
  );
}

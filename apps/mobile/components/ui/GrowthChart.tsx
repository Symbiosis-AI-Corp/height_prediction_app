import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, G, Line, Path, Text as SvgText } from "react-native-svg";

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

import { fontSize, theme } from "./theme";
import { useI18n } from "@/components/i18n";
import { useUnits } from "@/components/units";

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
  observed: ChartPoint[];
  projectionStart?: ChartPoint;
  predicted: ChartPoint;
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
  sex: number;
  labels: GrowthChartLabels;
};

const HEIGHT = 260;
const PADDING = { top: 16, right: 20, bottom: 24, left: 42 };

/**
 * The same chart as the web's, and deliberately so — the geometry, the scale
 * padding, the dedupe and the growth-curve projection all come from
 * @notch/core, unchanged. Only the drawing layer differs, and barely: this is
 * why the chart was hand-drawn in SVG rather than built on Recharts, which has
 * no React Native equivalent.
 *
 * The web sizes itself with a viewBox and no fixed width. React Native has no
 * intrinsic sizing, so the width is measured onLayout and the scales rebuilt
 * from it — which also means the chart adapts to rotation.
 */
export function GrowthChart({
  observed,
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
  const [width, setWidth] = useState(0);
  const [activeAge, setActiveAge] = useState<number | null>(null);

  const points = dedupeByAge(observed);
  const edges: ChartPoint[] = predictedRange
    ? [
        { ageYears: predicted.ageYears, heightCm: predictedRange.low },
        { ageYears: predicted.ageYears, heightCm: predictedRange.high },
      ]
    : [];
  // The bands' extremes join the domain, or the shading clips at the axis.
  const all = [
    ...points,
    ...(projectionStart ? [projectionStart] : []),
    predicted,
    ...(llmPredicted ? [llmPredicted] : []),
    ...edges,
    ...(referenceBand ? [...referenceBand.upper, ...referenceBand.lower] : []),
  ];

  // Nothing sensible to draw before the first layout pass.
  const ready = width > 0 && all.length > 0;
  const scales = ready
    ? buildScales(all, { width, height: HEIGHT, padding: PADDING })
    : null;

  const last = projectionStart ?? points[points.length - 1] ?? predicted;
  const projection = projectionOr(last, predicted, sex);
  const llmProjection = llmPredicted ? projectionOr(last, llmPredicted, sex) : [];
  const ages = growthInspectionAges(points, projection, llmProjection);
  const selected = activeAge != null && ages.includes(activeAge) ? activeAge : null;
  const markers = selected == null ? [] : [
    { label: labels.observed, color: theme.color.primary[700], height: points.find((p) => p.ageYears === selected)?.heightCm },
    { label: labels.predicted, color: theme.color.primary[600], height: selected === last.ageYears ? undefined : heightAlongPath(projection, selected) },
    { label: labels.llmPredicted, color: theme.color.accent[600], height: selected === last.ageYears ? undefined : heightAlongPath(llmProjection, selected) },
  ];
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const values = markers.flatMap(({ label, height }) =>
    height === undefined ? [] : [`${label} ${format.format(height)} ${heightUnitLabel(units, t)}`]);
  const readout = selected == null ? t.results.chart.inspectMobile : [t.results.atAge(selected), ...values].join(" · ");

  return (
    <View style={styles.figure}>
      <View style={styles.caption}>
        <Text style={styles.title}>{labels.title}</Text>
        <Text style={styles.units}>
          {labels.heightAxis} · {labels.ageAxis}
        </Text>
      </View>

      <View
        style={styles.plot}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {scales ? (
          <Svg width={width} height={HEIGHT}>
            {/* Draw the neutral population reference behind the grid and the
                child's violet projection so the two ranges stay distinct. */}
            {referenceBand ? (
              <Path
                d={bandPath(referenceBand.upper, referenceBand.lower, scales)}
                fill={theme.color.neutral[500]}
                fillOpacity={0.13}
              />
            ) : null}

            {/* Drawn before everything, so every line and marker sits on it. */}
            {predictedRange ? (
              <Path
                d={bandPath(
                  projectionOr(last, edges[1], sex),
                  projectionOr(last, edges[0], sex),
                  scales,
                )}
                fill={theme.color.primary[500]}
                fillOpacity={0.12}
              />
            ) : null}

            {scales.yTicks.map((cm) => (
              <G key={`y-${cm}`}>
                <Line
                  x1={scales.plot.left}
                  x2={scales.plot.right}
                  y1={scales.y(cm)}
                  y2={scales.y(cm)}
                  stroke={theme.semantic.border}
                  strokeWidth={1}
                />
                <SvgText
                  x={scales.plot.left - 8}
                  y={scales.y(cm) + 3}
                  textAnchor="end"
                  fontSize={10}
                  fill={theme.semantic.textMuted}
                >
                  {String(cm)}
                </SvgText>
              </G>
            ))}

            {scales.xTicks.map((age) => (
              <SvgText
                key={`x-${age}`}
                x={scales.x(age)}
                y={HEIGHT - 8}
                textAnchor="middle"
                fontSize={10}
                fill={theme.semantic.textMuted}
              >
                {String(age)}
              </SvgText>
            ))}

            {/* Growth-shaped projection, anchored at both ends — identical maths
                to the web, so the two platforms cannot disagree about the curve. */}
            <Path
              d={linePath(projection, scales)}
              fill="none"
              stroke={theme.color.primary[500]}
              strokeWidth={2}
              strokeDasharray="5,4"
              strokeLinecap="round"
            />

            {llmPredicted ? (
              <Path
                d={linePath(llmProjection, scales)}
                fill="none"
                stroke={theme.color.accent[500]}
                strokeWidth={2}
                strokeDasharray="2,4"
                strokeLinecap="round"
              />
            ) : null}

            {points.length > 1 ? (
              <Path
                d={linePath(points, scales)}
                fill="none"
                stroke={theme.color.primary[700]}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ) : null}

            {points.map((point) => (
              <Circle
                key={`o-${point.ageYears}`}
                cx={scales.x(point.ageYears)}
                cy={scales.y(point.heightCm)}
                r={4}
                fill={theme.color.primary[700]}
              />
            ))}

            {/* Rings for predictions, filled dots for measurements: the
                distinction survives greyscale and colourblindness. */}
            <Circle
              cx={scales.x(predicted.ageYears)}
              cy={scales.y(predicted.heightCm)}
              r={6}
              fill={theme.semantic.surface}
              stroke={theme.color.primary[600]}
              strokeWidth={3}
            />

            {llmPredicted ? (
              <Circle
                cx={scales.x(llmPredicted.ageYears)}
                cy={scales.y(llmPredicted.heightCm)}
                r={6}
                fill={theme.semantic.surface}
                stroke={theme.color.accent[600]}
                strokeWidth={3}
              />
            ) : null}
            {selected != null ? (
              <G>
                <Line x1={scales.x(selected)} x2={scales.x(selected)}
                  y1={scales.plot.top} y2={scales.plot.bottom}
                  stroke={theme.semantic.borderStrong} strokeDasharray="3,3" />
                {markers.map(({ label, color, height }) => height === undefined ? null : (
                  <Circle key={label} cx={scales.x(selected)} cy={scales.y(height)}
                    r={4} fill={color} stroke={theme.semantic.surface} strokeWidth={1.5} />
                ))}
              </G>
            ) : null}
          </Svg>
        ) : null}
        {scales ? (
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="adjustable"
            accessibilityLabel={labels.title}
            accessibilityValue={{ text: readout }}
            accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
            onAccessibilityAction={(event) => {
              const index = selected == null ? -1 : ages.indexOf(selected);
              const step = event.nativeEvent.actionName === "increment" ? 1 : -1;
              setActiveAge(ages[Math.max(0, Math.min(ages.length - 1, index + step))]);
            }}
            onPress={(event) => setActiveAge(nearestChartAge(ages, scales, event.nativeEvent.locationX))}
          />
        ) : null}
      </View>

      <Text style={styles.legendLabel}>{readout}</Text>
      <View style={styles.legend}>
        <LegendItem color={theme.color.primary[700]} label={labels.observed} />
        <LegendItem color={theme.color.primary[600]} label={labels.predicted} ring />
        {llmPredicted ? (
          <LegendItem
            color={theme.color.accent[600]}
            label={labels.llmPredicted}
            ring
          />
        ) : null}
        {predictedRange && labels.range ? (
          <View style={styles.legendItem}>
            {/* A wide, flat swatch rather than a dot, so it reads as an area. */}
            <View style={styles.rangeSwatch} />
            <Text style={styles.legendLabel}>{labels.range}</Text>
          </View>
        ) : null}
        {referenceBand && labels.typicalBand ? (
          <View style={styles.legendItem}>
            <View style={styles.typicalSwatch} />
            <Text style={styles.legendLabel}>{labels.typicalBand}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Falls back to a straight segment when the reference curve offers no shape. */
function projectionOr(from: ChartPoint, to: ChartPoint, sex: number): ChartPoint[] {
  const curve = growthProjection(from, to, sex);
  return curve.length ? curve : [from, to];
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
    <View style={styles.legendItem}>
      <View
        style={[
          styles.swatch,
          ring
            ? { borderColor: color, borderWidth: 2.5, backgroundColor: theme.semantic.surface }
            : { backgroundColor: color },
        ]}
      />
      <Text style={styles.legendLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  figure: { gap: theme.space[3] },
  caption: { gap: 2 },
  title: {
    fontSize: fontSize.xs,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: theme.semantic.textSecondary,
  },
  units: { fontSize: fontSize.xs, color: theme.semantic.textMuted },
  plot: { height: HEIGHT, width: "100%" },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: theme.space[4] },
  legendItem: { flexDirection: "row", alignItems: "center", gap: theme.space[1] + 2 },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  rangeSwatch: {
    width: 16,
    height: 10,
    borderRadius: 2,
    backgroundColor: theme.color.primary[500],
    opacity: 0.25,
  },
  typicalSwatch: {
    width: 16,
    height: 10,
    borderRadius: 2,
    backgroundColor: theme.color.neutral[500],
    opacity: 0.3,
  },
  legendLabel: { fontSize: fontSize.xs, color: theme.semantic.textSecondary },
});

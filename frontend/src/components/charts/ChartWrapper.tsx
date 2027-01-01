import React, { useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Tooltip,
  Legend,
  ChartData,
  ChartOptions,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { GLOBAL_TOKENS } from '../../theme/roleThemes';

if (Platform.OS === 'web') {
  ChartJS.register(
    CategoryScale,
    LinearScale,
    BarElement,
    PointElement,
    LineElement,
    ArcElement,
    Tooltip,
    Legend
  );
}

export type ChartKind = 'bar' | 'line' | 'doughnut';

interface ChartWrapperProps {
  title: string;
  type: ChartKind;
  labels: string[];
  values: number[];
  accentColor: string;
}

const DOUGHNUT_PALETTE = ['#0F2744', '#2563EB', '#0D9488', '#7C3AED', '#D97706', '#DC2626'];

/**
 * Renders a Chart.js chart via `react-chartjs-2` on Web and a lightweight
 * native summary list on iOS/Android so all targets compile cleanly.
 *
 * @param props Chart heading, series type, labels, values, and role accent color.
 */
export function ChartWrapper({ title, type, labels, values, accentColor }: ChartWrapperProps) {
  const chartData = useMemo<ChartData<'bar' | 'line' | 'doughnut'>>(() => {
    const backgroundColor =
      type === 'doughnut'
        ? labels.map((_, i) => DOUGHNUT_PALETTE[i % DOUGHNUT_PALETTE.length])
        : accentColor;

    return {
      labels,
      datasets: [
        {
          label: title,
          data: values,
          backgroundColor,
          borderColor: accentColor,
          borderWidth: type === 'line' ? 2 : 1,
          fill: type === 'line' ? false : true,
        },
      ],
    };
  }, [title, type, labels, values, accentColor]);

  const options = useMemo<ChartOptions<'bar' | 'line' | 'doughnut'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: type === 'doughnut' } },
    }),
    [type]
  );

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      {Platform.OS === 'web' ? (
        <View style={styles.canvasWrap}>
          {type === 'bar' && <Bar data={chartData as ChartData<'bar'>} options={options as ChartOptions<'bar'>} />}
          {type === 'line' && <Line data={chartData as ChartData<'line'>} options={options as ChartOptions<'line'>} />}
          {type === 'doughnut' && (
            <Doughnut
              data={chartData as ChartData<'doughnut'>}
              options={options as ChartOptions<'doughnut'>}
            />
          )}
        </View>
      ) : (
        <View style={styles.fallbackList}>
          {labels.map((label, idx) => (
            <Text key={label} style={styles.fallbackRow}>
              {label}: <Text style={styles.fallbackValue}>{values[idx] ?? 0}</Text>
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 16,
    gap: 12,
  },
  title: { fontSize: 15, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  canvasWrap: { height: 240, width: '100%' },
  fallbackList: { gap: 6 },
  fallbackRow: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  fallbackValue: { fontWeight: '700', color: GLOBAL_TOKENS.foreground },
});

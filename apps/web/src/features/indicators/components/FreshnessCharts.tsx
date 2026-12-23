import type { FreshnessLight } from '@nexoedu/shared';
import { Area, AreaChart, Pie, PieChart, ResponsiveContainer, Tooltip, YAxis } from 'recharts';
import { formatDay, LIGHTS, type FreshnessPoint } from '../indicators.rules';

const LIGHT_FILLS: Record<FreshnessLight, string> = {
  GREEN: 'var(--color-baq-green-500)',
  YELLOW: 'var(--color-baq-yellow-500)',
  RED: 'var(--color-status-danger)',
};

/** Dona del semáforo. La leyenda con los números va al lado, en texto. */
export function FreshnessDonut({ counts }: { counts: Record<FreshnessLight, number> }) {
  const data = LIGHTS.filter((light) => counts[light] > 0).map((light) => ({
    light,
    count: counts[light],
    fill: LIGHT_FILLS[light],
  }));
  return (
    <PieChart width={168} height={168} accessibilityLayer={false}>
      <Pie
        data={data}
        dataKey="count"
        nameKey="light"
        innerRadius={62}
        outerRadius={84}
        startAngle={90}
        endAngle={-270}
        stroke="none"
        isAnimationActive={false}
      />
    </PieChart>
  );
}

/** Evolución del "% actualizados" en el periodo. */
export function FreshnessTrend({ points }: { points: FreshnessPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={72}>
      <AreaChart data={points} margin={{ top: 4, right: 2, bottom: 0, left: 2 }}>
        {/* De 0 a 100: un eje recortado haría ver enorme un cambio de 2 puntos. */}
        <YAxis hide domain={[0, 100]} />
        <Tooltip
          formatter={(value) => [`${String(value)} %`, 'Actualizados']}
          labelFormatter={(_, payload) => {
            const point = payload[0]?.payload as FreshnessPoint | undefined;
            return point ? formatDay(point.date) : '';
          }}
        />
        <Area
          dataKey="percent"
          stroke="var(--color-baq-green-500)"
          strokeWidth={2}
          fill="var(--color-baq-green-50)"
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

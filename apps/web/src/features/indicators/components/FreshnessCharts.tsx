import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatDay, type FreshnessPoint } from '../indicators.rules';

/** Evolución del "% actualizados" en el periodo, con el valor de hoy marcado. */
export function FreshnessTrend({ points }: { points: FreshnessPoint[] }) {
  const first = points[0]!;
  const middle = points[Math.floor((points.length - 1) / 2)]!;
  const last = points[points.length - 1]!;
  const ticks = [...new Set([first.date, middle.date, last.date])];
  return (
    <ResponsiveContainer width="100%" height={136}>
      <AreaChart data={points} margin={{ top: 20, right: 12, bottom: 0, left: 0 }}>
        <XAxis
          dataKey="date"
          ticks={ticks}
          interval="preserveStartEnd"
          tickFormatter={(date: string) => formatDay(date, false)}
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 12, fill: 'var(--color-text-muted)' }}
        />
        {/* De 0 a 100: un eje recortado haría ver enorme un cambio de 2 puntos. */}
        <YAxis
          domain={[0, 100]}
          ticks={[0, 50, 100]}
          width={28}
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 11, fill: 'var(--color-text-muted)' }}
        />
        <Tooltip
          formatter={(value) => [`${String(value)} %`, 'Actualizados']}
          labelFormatter={(date) => formatDay(String(date))}
        />
        <Area
          dataKey="percent"
          stroke="var(--color-baq-green-600)"
          strokeWidth={2.5}
          fill="var(--color-baq-green-100)"
          fillOpacity={0.55}
          isAnimationActive={false}
          // Solo se marca el último punto, con su valor encima.
          dot={({ cx, cy, index }) =>
            index === points.length - 1 ? (
              <g key="last">
                <circle cx={cx} cy={cy} r={5} fill="var(--color-baq-green-600)" />
                <text
                  x={(cx ?? 0) + 8}
                  y={(cy ?? 0) - 11}
                  textAnchor="end"
                  fontSize={13}
                  fontWeight={700}
                  fill="var(--color-baq-green-700)"
                >
                  {last.percent} %
                </text>
              </g>
            ) : (
              <g key={index} />
            )
          }
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

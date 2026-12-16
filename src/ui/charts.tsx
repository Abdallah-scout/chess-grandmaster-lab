import { tr } from '../i18n'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const BRASS = '#dcb557', LINE = '#3d3423', MUTED = '#b5aa90', IVORY = '#f3ecd9'
const axis = { stroke: LINE, tick: { fill: MUTED, fontSize: 13 }, tickLine: false } as const
const Tip = ({ active, payload, unit, text }: { active?: boolean; payload?: { payload: Record<string, unknown>; value: number }[]; unit?: string; text?: (p: Record<string, unknown>) => string }) =>
  active && payload?.length ? <div className="tip">{text ? text(payload[0].payload) : `${payload[0].payload.full ?? payload[0].payload.x}: ${payload[0].value}${unit ?? ''}`}</div> : null

export interface Point { x: string; y: number | null; full?: string }
/** Every chart has a table with the same numbers for screen readers and for anyone who prefers reading them. */
const Table = ({ data, label, unit = '' }: { data: Point[]; label: string; unit?: string }) => <details><summary>{tr`Show as table`}</summary><table><thead><tr><th scope="col">{tr`Period`}</th><th scope="col" className="num">{label}</th></tr></thead><tbody>{data.map((d) => <tr key={d.full ?? d.x}><td>{d.full ?? d.x}</td><td className="num">{d.y === null ? tr`None` : `${d.y}${unit}`}</td></tr>)}</tbody></table></details>

export function BarsOf({ data, label, unit, goal }: { data: Point[]; label: string; unit?: string; goal?: number }) {
  return <div><div className="chart" role="img" aria-label={tr`${label} over time. The table below has the values.`}><ResponsiveContainer><BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barCategoryGap="25%"><CartesianGrid vertical={false} stroke={LINE} /><XAxis dataKey="x" {...axis} interval="preserveStartEnd" /><YAxis {...axis} axisLine={false} allowDecimals={false} /><Tooltip content={<Tip unit={unit} />} cursor={{ fill: '#ffffff0d' }} />{goal ? <ReferenceLine y={goal} ifOverflow="extendDomain" stroke={IVORY} strokeDasharray="4 4" label={{ value: tr`Goal`, fill: MUTED, fontSize: 12, position: 'insideTopRight' }} /> : null}<Bar dataKey="y" fill={BRASS} radius={[4, 4, 0, 0]} maxBarSize={34} isAnimationActive={false} /></BarChart></ResponsiveContainer></div><Table data={data} label={label} unit={unit} /></div>
}
export function LineOf({ data, label, unit, domain }: { data: Point[]; label: string; unit?: string; domain?: [number, number] }) {
  return <div><div className="chart" role="img" aria-label={tr`${label} over time. The table below has the values.`}><ResponsiveContainer><LineChart data={data} margin={{ top: 8, right: 12, left: -6, bottom: 0 }}><CartesianGrid vertical={false} stroke={LINE} /><XAxis dataKey="x" {...axis} interval="preserveStartEnd" minTickGap={24} /><YAxis {...axis} axisLine={false} domain={domain ?? ['dataMin - 25', 'dataMax + 25']} allowDecimals={false} /><Tooltip content={<Tip unit={unit} />} cursor={{ stroke: MUTED }} /><Line dataKey="y" stroke={BRASS} strokeWidth={2} dot={data.length < 15 ? { r: 4, fill: BRASS, strokeWidth: 0 } : false} activeDot={{ r: 5, stroke: IVORY }} connectNulls isAnimationActive={false} /></LineChart></ResponsiveContainer></div><Table data={data} label={label} unit={unit} /></div>
}
/** Winning chances through a game. White's share is filled, as on the evaluation bar. Click to jump to the move. */
export function AreaOf({ data, at, onPick }: { data: { x: number; y: number; name?: string; s?: string }[]; at: number; onPick: (x: number) => void }) {
  return <div className="chart evalchart" role="img" aria-label={tr`White’s winning chances through the game`}><ResponsiveContainer><AreaChart data={data} margin={{ top: 0, right: 0, left: 0, bottom: 0 }} onClick={(e) => { const i = Number(e?.activeTooltipIndex); if (Number.isFinite(i) && data[i]) onPick(data[i].x) }}><XAxis dataKey="x" type="number" domain={[0, 'dataMax']} hide /><YAxis domain={[0, 100]} hide /><Tooltip content={<Tip text={(p) => (p.name ? `${p.name}, ${p.s}` : tr`Start`)} />} cursor={{ stroke: BRASS }} /><ReferenceLine y={50} stroke={MUTED} strokeOpacity={0.5} /><ReferenceLine x={at} stroke={BRASS} strokeWidth={2} /><Area dataKey="y" stroke={IVORY} strokeWidth={1.5} fill={IVORY} fillOpacity={0.8} isAnimationActive={false} activeDot={{ r: 4, fill: BRASS }} /></AreaChart></ResponsiveContainer></div>
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const pad = (n: number) => String(n).padStart(2, '0');

function clock12(d: Date) {
  const h = d.getHours();
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return {
    hour12,
    meridiem: h < 12 ? 'AM' : 'PM',
    minutes: pad(d.getMinutes()),
    seconds: pad(d.getSeconds()),
  };
}

export function formatScheduleChip(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';

  const { hour12, meridiem, minutes, seconds } = clock12(d);
  const time = `${hour12}:${minutes}:${seconds} ${meridiem}`;

  const daysAway = Math.floor((d.getTime() - Date.now()) / 86_400_000);
  if (daysAway >= 7 || daysAway <= -7) {
    return `${MONTHS[d.getMonth()]} ${d.getDate()} ${time}`;
  }
  return `${DAYS[d.getDay()]} ${time}`;
}

export function formatMailTimestamp(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const { hour12, meridiem, minutes } = clock12(d);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${hour12}:${minutes} ${meridiem}`;
}

export function toDatetimeLocalValue(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

export function fromDatetimeLocalValue(value: string): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function tomorrowAt(hour: number, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hour, minute, 0, 0);
  return d;
}

export function formatRelativeToNow(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  const abs = Math.abs(diff);
  const suffix = diff < 0 ? 'ago' : '';
  const prefix = diff >= 0 ? 'in' : '';

  const unit = (n: number, label: string) =>
    `${prefix} ${n} ${label}${n === 1 ? '' : 's'} ${suffix}`.trim();

  if (abs < 60_000) return diff < 0 ? 'just now' : 'in a few seconds';
  if (abs < 3_600_000) return unit(Math.round(abs / 60_000), 'minute');
  if (abs < 86_400_000) return unit(Math.round(abs / 3_600_000), 'hour');
  return unit(Math.round(abs / 86_400_000), 'day');
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return rest ? `${m}m ${rest}s` : `${m}m`;
}

export const pluralise = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`;

export const initialOf = (value: string) => (value.trim()[0] ?? '?').toUpperCase();

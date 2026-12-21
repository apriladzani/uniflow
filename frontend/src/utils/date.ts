/** Format a local calendar date without converting it through UTC. */
export const localDateKey = (date: Date = new Date()): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Format a local wall-clock timestamp without converting it through UTC. */
export const localDateTimeValue = (date: Date = new Date()): string =>
  `${localDateKey(date)} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;

/** Parse a MySQL DATETIME as a local wall-clock timestamp, never as UTC. */
export const parseLocalDateTime = (value: string): Date => {
  const [datePart, timePart = '00:00:00'] = value.replace('T', ' ').split(' ');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hours = 0, minutes = 0, secondsPart = '0'] = timePart.split(':');
  const [seconds, milliseconds = '0'] = secondsPart.split('.');
  return new Date(year, month - 1, day, Number(hours), Number(minutes), Number(seconds), Number(milliseconds.padEnd(3, '0').slice(0, 3)));
};

/** Monday 00:00 of the week that contains `date`, in local time. */
export const startOfWeek = (date: Date = new Date()): Date => {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
};

/** The Monday to Sunday range that contains `date`, for example "21–27 Dec 2026". */
export const weekRangeLabel = (date: Date = new Date()): string => {
  const start = startOfWeek(date);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const month = (value: Date) => value.toLocaleDateString('en-GB', { month: 'short' });
  if (start.getFullYear() !== end.getFullYear()) {
    return `${start.getDate()} ${month(start)} ${start.getFullYear()} – ${end.getDate()} ${month(end)} ${end.getFullYear()}`;
  }
  return start.getMonth() === end.getMonth()
    ? `${start.getDate()}–${end.getDate()} ${month(end)} ${end.getFullYear()}`
    : `${start.getDate()} ${month(start)} – ${end.getDate()} ${month(end)} ${end.getFullYear()}`;
};

/** Short date for a YYYY-MM-DD key, for example "21 Dec". The year is added when it is not this year. */
export const shortDate = (key: string): string => {
  if (!key) return 'No date';
  const date = parseLocalDateTime(key);
  if (Number.isNaN(date.getTime())) return key;
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' as const } : {}),
  });
};

/** Short date and time for a stored timestamp, for example "21 Dec, 14:05". */
export const shortDateTime = (value: string): string => {
  if (!value) return '';
  // Values with a zone (…Z) are instants; the rest are local wall-clock times.
  const date = /Z$|[+-]\d{2}:\d{2}$/.test(value) ? new Date(value) : parseLocalDateTime(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${shortDate(localDateKey(date))}, ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

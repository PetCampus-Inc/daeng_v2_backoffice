import { createParser } from 'nuqs';

/** 실제로 있는 날짜의 `YYYY-MM-DD`인지. `2026-02-30`, `2026-1-1`, 공백 같은 값은 아니다. */
export function isDateText(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** 날짜 주소 값. 실제로 있는 `YYYY-MM-DD`만 받고, 그 밖의 값은 비운 것으로 본다. */
export const parseAsDateText = createParser({
  parse: (value) => (isDateText(value) ? value : null),
  serialize: (value: string) => value,
});

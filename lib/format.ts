/** Как число и дата читаются на экране. Без импортов Node: им пользуются и экраны. */

/** Разряды разделяются неразрывным пробелом, чтобы число не переносилось по середине. */
export function formatCount(value: number): string {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? "−" : "";
  return sign + String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");
}

/** Выше +100 % рост печатается множителем: «×22» читается лучше, чем «+2102 %». */
export function formatTrendValue(trendPct: number): string {
  if (trendPct > 1) return `×${formatFactor(1 + trendPct)}`;

  const percent = Math.round(trendPct * 100);
  if (percent === 0) return "0%";
  return `${percent > 0 ? "+" : "−"}${Math.abs(percent)}%`;
}

/** `22` и `2,5`: не больше одного знака после запятой, дробная часть через запятую, без лишнего нуля. */
function formatFactor(value: number): string {
  return value.toFixed(1).replace(/\.0$/, "").replace(".", ",");
}

const MONTHS = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
] as const;

const MONTHS_SHORT = [
  "янв",
  "фев",
  "мар",
  "апр",
  "мая",
  "июн",
  "июл",
  "авг",
  "сен",
  "окт",
  "ноя",
  "дек",
] as const;

/** `2026-12-09` → `9 декабря 2026`. Всё остальное печатается как пришло. */
export function formatRankingDate(iso: string): string {
  const day = parseIsoDay(iso);
  return day === null ? iso : `${day.day} ${MONTHS[day.month - 1]} ${day.year}`;
}

/** `2026-12-23T10:05:00.000Z` → `23 декабря 2026, 10:05 UTC`: сохранённая метка времени — в UTC. */
export function formatTimestamp(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  if (!match) return iso;

  const month = Number(match[2]);
  if (month < 1 || month > MONTHS.length) return iso;

  return `${Number(match[3])} ${MONTHS[month - 1]} ${match[1]}, ${match[4]}:${match[5]} UTC`;
}

/** `1` → `+1`, отрицательное значение получает настоящий знак минуса, `0` остаётся без знака. */
export function formatSigned(value: number): string {
  const text = formatPoints(value);
  if (value > 0) return `+${text}`;
  return text.replace("-", "−");
}

/** `1–7 дек`: дни, которые покрывает спарклайн, чтобы линия и числа не расходились. */
export function formatDayRange(dates: readonly string[]): string {
  const first = dates.length > 0 ? parseIsoDay(dates[0]) : null;
  const last = first === null ? null : parseIsoDay(dates[dates.length - 1]);
  if (first === null || last === null) return "";

  const head = `${first.day} ${MONTHS_SHORT[first.month - 1]}`;
  if (dates.length === 1) return head;
  if (first.month === last.month) return `${first.day}–${last.day} ${MONTHS_SHORT[first.month - 1]}`;

  return `${head} — ${last.day} ${MONTHS_SHORT[last.month - 1]}`;
}

/** Русское склонение слова «вопрос»: `1 вопрос`, `2 вопроса`, `5 вопросов`. */
export function formatQuestionCount(count: number): string {
  const tail = Math.abs(count) % 100;
  const last = tail % 10;
  if (tail > 10 && tail < 20) return `${count} вопросов`;
  if (last === 1) return `${count} вопрос`;
  if (last >= 2 && last <= 4) return `${count} вопроса`;
  return `${count} вопросов`;
}

/** Баллы: не больше одного знака после запятой, дробная часть через запятую: `1,5`, `2`. */
export function formatPoints(value: number): string {
  return formatFactor(value);
}

/** Баллы с русским словом: `1 балл`, `1,5 балла`, `0 баллов`. */
export function formatPointCount(value: number): string {
  if (!Number.isInteger(value)) return `${formatPoints(value)} балла`;
  return `${formatPoints(value)} ${pointWord(value)}`;
}

function pointWord(count: number): string {
  const tail = Math.abs(count) % 100;
  const last = tail % 10;
  if (tail > 10 && tail < 20) return "баллов";
  if (last === 1) return "балл";
  if (last >= 2 && last <= 4) return "балла";
  return "баллов";
}

type IsoDay = { year: number; month: number; day: number };

function parseIsoDay(iso: string): IsoDay | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;

  const month = Number(match[2]);
  if (month < 1 || month > MONTHS.length) return null;

  return { year: Number(match[1]), month, day: Number(match[3]) };
}


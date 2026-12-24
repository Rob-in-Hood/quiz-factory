/** Геометрия семидневной линии на карточке. Чистая функция: одни и те же числа дают один и тот же путь. */

export type SparklineGeometry = { line: string; area: string };

/** Значения занимают всю высоту; одинаковые дни рисуются через середину, а не по нижнему краю. */
export function sparklineGeometry(
  values: readonly number[],
  width: number,
  height: number,
): SparklineGeometry {
  if (values.length === 0) return { line: "", area: "" };

  const max = Math.max(...values);
  const min = Math.min(...values);
  const flat = max === min;
  const x = (index: number) =>
    round(values.length === 1 ? width / 2 : (index / (values.length - 1)) * width);
  const y = (value: number) =>
    round(flat ? height / 2 : height - ((value - min) / (max - min)) * height);

  const line = `M ${values.map((value, index) => `${x(index)},${y(value)}`).join(" L ")}`;

  return { line, area: `${line} L ${round(width)},${round(height)} L 0,${round(height)} Z` };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

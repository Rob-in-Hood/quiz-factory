import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";

type SkeletonShape = "bar" | "control" | "circle" | "card";

const SHAPES: Record<SkeletonShape, string> = {
  bar: "rounded",
  control: "rounded-ticket",
  circle: "rounded-full",
  card: "rounded-card",
};

// Тон, полоса и пробег — встроенные утилиты; кадры `animate-shimmer` живут в @theme.
const SWEEP =
  "bg-skeleton bg-linear-to-r from-transparent from-30% via-white/70 via-50% to-transparent to-70% bg-size-[200%_100%] bg-no-repeat animate-shimmer motion-reduce:animate-none motion-reduce:bg-none";

type Props = {
  /** Истина, пока значение в пути: элемент держит своё место невидимым. */
  loading: boolean;
  /** Образец текста, который держит место значения, пока значения нет. */
  placeholder?: string;
  children: ReactNode;
  /** Раскладка обёртки, пока она держит место: выравнивание, отступы, ширина колонки. */
  className?: string;
  /** Радиус пробега: тот же, что у элемента. */
  shape?: SkeletonShape;
};

/** Оборачивает обычный элемент: пока идёт `loading`, элемент или его образец остаётся в раскладке невидимым. */
export function Skeleton({
  loading,
  placeholder,
  children,
  className = "",
  shape = "bar",
}: Props) {
  if (!loading) return <>{children}</>;

  return (
    <div aria-hidden="true" className={`relative ${SHAPES[shape]} ${className}`.trim()}>
      <div className="invisible">
        {placeholder === undefined ? children : withCopy(children, placeholder)}
      </div>
      <div className={`absolute inset-0 ${SHAPES[shape]} ${SWEEP}`} />
    </div>
  );
}

/** Подставляет образец внутрь обёрнутого элемента, чтобы текст сохранил тип самого элемента. */
function withCopy(children: ReactNode, placeholder: string): ReactNode {
  if (!isValidElement(children)) return placeholder;

  const element = children as ReactElement<{ children?: ReactNode }>;
  return cloneElement(element, {}, placeholder);
}

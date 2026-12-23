import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";

type SkeletonShape = "bar" | "control" | "circle" | "card";

const SHAPES: Record<SkeletonShape, string> = {
  bar: "rounded",
  control: "rounded-ticket",
  circle: "rounded-full",
  card: "rounded-card",
};

// The tone, the band and the sweep are built-in utilities; the keyframes of `animate-shimmer` live in @theme.
const SWEEP =
  "bg-skeleton bg-linear-to-r from-transparent from-30% via-white/70 via-50% to-transparent to-70% bg-size-[200%_100%] bg-no-repeat animate-shimmer motion-reduce:animate-none motion-reduce:bg-none";

type Props = {
  /** True while the value is on its way: the element keeps its place unseen. */
  loading: boolean;
  /** Sample copy that holds the room the value takes while it is not there. */
  placeholder?: string;
  children: ReactNode;
  /** Layout of the wrapper while it holds the place: alignment, margins, a column width. */
  className?: string;
  /** Radius of the sweep: the one the element has. */
  shape?: SkeletonShape;
};

/** Wraps an ordinary element: while `loading`, the element or its placeholder stays in the layout, unseen. */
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

/** Puts the placeholder into the wrapped element, so the copy keeps the element's own type. */
function withCopy(children: ReactNode, placeholder: string): ReactNode {
  if (!isValidElement(children)) return placeholder;

  const element = children as ReactElement<{ children?: ReactNode }>;
  return cloneElement(element, {}, placeholder);
}

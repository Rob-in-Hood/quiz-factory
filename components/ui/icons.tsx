type IconProps = {
  className?: string;
};

/** Pencil: the way into the editor, shown where hover is not available. */
export function PencilIcon({ className = "" }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className={`size-3.5 shrink-0 ${className}`.trim()}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M11.6 2.4a1.6 1.6 0 0 1 2.3 2.3L6 12.6l-3.4.8.8-3.4z" />
      <path d="M10.4 3.6l2.3 2.3" />
    </svg>
  );
}

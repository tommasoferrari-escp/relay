/** The icon set: one stroke weight, drawn on a 20 by 20 grid. Never use a text glyph or an emoji in place of an icon. */
const PATHS = {
  check: "M4.5 10.5l3.5 3.5 7.5-8",
  x: "M5.5 5.5l9 9M14.5 5.5l-9 9",
  arrow: "M4 10h12M11.5 5.5L16 10l-4.5 4.5",
  down: "M10 4v12M5.5 11.5L10 16l4.5-4.5",
  lock: "M6 9V7a4 4 0 018 0v2M5 9h10v7H5z",
  info: "M10 9v4.5M10 6.4v.2M10 17.5a7.5 7.5 0 100-15 7.5 7.5 0 000 15z",
  alert: "M10 7.5v4M10 14.2v.2M9 3.6L2.6 15a1.1 1.1 0 001 1.6h12.8a1.1 1.1 0 001-1.6L11 3.6a1.1 1.1 0 00-2 0z",
  person: "M10 10a3.25 3.25 0 100-6.5 3.25 3.25 0 000 6.5zM3.75 16.5c.6-2.7 3.1-4.25 6.25-4.25s5.65 1.55 6.25 4.25",
  copy: "M7.5 7.5v-3h8v8h-3M4.5 7.5h8v8h-8z",
  external: "M8 5H5v10h10v-3M11 4.5h4.5V9M15.5 4.5L9.5 10.5",
  calendar: "M4 6h12v10H4zM4 9h12M7 3.5V6M13 3.5V6",
  file: "M6 3.5h5.5L15 7v9.5H6zM11.5 3.5V7H15",
  bank: "M3.5 8L10 4l6.5 4M5 8.5v6M8.5 8.5v6M11.5 8.5v6M15 8.5v6M3.5 16h13",
  database: "M4.5 6c0-1.4 2.5-2.5 5.5-2.5S15.5 4.6 15.5 6 13 8.5 10 8.5 4.5 7.4 4.5 6zM4.5 6v8c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V6M4.5 10c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5",
  key: "M12.5 10a3.5 3.5 0 110-7 3.5 3.5 0 010 7zM10 9l-6.5 6.5V17H6v-1.5h1.5V14H9l1.5-1.5",
  trash: "M4.5 6h11M8 6V4h4v2M6 6l.6 10h6.8L14 6",
  refresh: "M15.5 10a5.5 5.5 0 01-9.6 3.7M4.5 10a5.5 5.5 0 019.6-3.7M14.5 3v3.5H11M5.5 17v-3.5H9",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className, title }: { name: IconName; className?: string; title?: string }) {
  return (
    <svg className={className ? `icon ${className}` : "icon"} viewBox="0 0 20 20" aria-hidden={title ? undefined : true} role={title ? "img" : undefined} focusable="false">
      {title ? <title>{title}</title> : null}
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The Relay mark: data on the left, a boundary, one answer on the right. */
export function Mark() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false" fill="none">
      <rect x="1.5" y="3.5" width="7" height="13" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M11.5 2v16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="16" cy="10" r="2.25" fill="var(--color-accent)" />
    </svg>
  );
}

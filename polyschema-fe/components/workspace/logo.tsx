export function Logo() {
  return (
    <span
      aria-hidden="true"
      className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-foreground text-background"
    >
      <svg viewBox="0 0 16 16" className="size-3.5" fill="currentColor">
        <rect x="1" y="1" width="6" height="14" rx="1.5" />
        <rect x="9" y="1" width="6" height="6" rx="1.5" opacity="0.65" />
        <rect x="9" y="9" width="6" height="6" rx="1.5" opacity="0.35" />
      </svg>
    </span>
  );
}

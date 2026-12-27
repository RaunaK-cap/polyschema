const DOTS = [0, 1, 2, 3, 4];

/** The sidebar icon drawn in dots: solid for the sidebar, faint for the canvas. */
export function DotPanelIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      {DOTS.flatMap((row) =>
        DOTS.map((column) => (
          <circle
            key={`${row}-${column}`}
            cx={2 + column * 3}
            cy={2 + row * 3}
            r={1.1}
            opacity={column < 2 ? 1 : 0.3}
          />
        ))
      )}
    </svg>
  );
}

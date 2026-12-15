"use client";

import * as React from "react";

const chartClassName =
  "flex justify-center text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/50 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-none [&_.recharts-sector[stroke='#fff']]:stroke-transparent [&_.recharts-surface]:outline-none";

export const linePatterns = [undefined, "8 4", "3 3", "10 3 2 3", "2 4"] as const;

export type LegendSeries = { slug: string; name: string; color: string };

export function shortDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function Figure({
  title,
  caption,
  source,
  children
}: {
  title: string;
  caption: string;
  source?: string;
  children: React.ReactNode;
}) {
  return (
    <figure className="my-8 rounded-lg border border-border/70 bg-card p-4 sm:p-6">
      <figcaption className="mb-4 space-y-1.5">
        <h3 className="text-base font-semibold text-foreground sm:text-lg">{title}</h3>
        <p className="text-sm leading-6 text-muted">{caption}</p>
      </figcaption>
      {children}
      {source ? <p className="mt-3 text-xs text-muted">{source}</p> : null}
    </figure>
  );
}

export function ChartSurface({
  className,
  height,
  ariaLabel,
  children
}: {
  className: string;
  height: number;
  ariaLabel?: string;
  children: (width: number) => React.ReactNode;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [width, setWidth] = React.useState(0);

  React.useEffect(() => {
    const updateWidth = () => {
      const nextWidth = ref.current?.clientWidth ?? 0;
      if (nextWidth > 0) setWidth(nextWidth);
    };

    updateWidth();
    const frame = typeof window.requestAnimationFrame === "function" ? window.requestAnimationFrame(updateWidth) : null;
    const timeout = window.setTimeout(updateWidth, 50);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateWidth);
    const poll = observer || typeof window.setInterval !== "function" ? null : window.setInterval(updateWidth, 100);
    if (observer && ref.current) observer.observe(ref.current);
    if (typeof window.addEventListener === "function") window.addEventListener("resize", updateWidth);
    return () => {
      if (frame !== null && typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
      observer?.disconnect();
      if (poll) window.clearInterval(poll);
      if (typeof window.removeEventListener === "function") window.removeEventListener("resize", updateWidth);
    };
  }, []);

  return (
    <div ref={ref} className={`${chartClassName} ${className}`} style={{ minHeight: height }} aria-label={ariaLabel}>
      <div className="h-full w-full">{width > 0 ? children(width) : null}</div>
    </div>
  );
}

export function SeriesLegend({ series }: { series: readonly LegendSeries[] }) {
  return (
    <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-border/70 pt-3 text-xs" role="list" aria-label="Chart legend">
      {series.map((game, index) => (
        <span key={game.slug} className="inline-flex items-center gap-1.5 text-muted" role="listitem">
          <svg className="h-2 w-5" viewBox="0 0 20 8" aria-hidden>
            <line
              x1="0"
              y1="4"
              x2="20"
              y2="4"
              stroke={game.color}
              strokeWidth="2"
              strokeDasharray={linePatterns[index % linePatterns.length]}
            />
          </svg>
          {game.name}
        </span>
      ))}
    </div>
  );
}

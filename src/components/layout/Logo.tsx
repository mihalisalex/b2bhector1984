import { cn } from "@/lib/cn";
import { LOGO_PATHS, LOGO_VIEWBOX } from "@/lib/logoPaths";

export function Logo({ inverted = false, className }: { inverted?: boolean; className?: string }) {
  return (
    <svg
      viewBox={LOGO_VIEWBOX}
      role="img"
      aria-label="Hector Footwear"
      // The outline thickens the hairlines, which would otherwise fade out at header size.
      fill="currentColor"
      stroke="currentColor"
      strokeWidth={2.5}
      fillRule="evenodd"
      className={cn("block h-8 w-auto shrink-0 sm:h-10", inverted ? "text-white" : "text-ink", className)}
    >
      {LOGO_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

import { cn } from "@/lib/cn";
import { LOGO_PATHS, LOGO_VIEWBOX } from "@/lib/logoPaths";

export function Logo({ inverted = false, className }: { inverted?: boolean; className?: string }) {
  return (
    <svg
      viewBox={LOGO_VIEWBOX}
      role="img"
      aria-label="Hector Footwear"
      // A whisper of outline so the hairlines survive at header size; more makes the logo look bold.
      fill="currentColor"
      stroke="currentColor"
      strokeWidth={0.8}
      fillRule="evenodd"
      className={cn("block h-8 w-auto shrink-0 sm:h-10", inverted ? "text-white" : "text-ink", className)}
    >
      {LOGO_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

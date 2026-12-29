import { cn } from "@/lib/cn";
import { LOGO_PATH, LOGO_VIEWBOX } from "@/lib/logoPaths";

export function Logo({ inverted = false, className }: { inverted?: boolean; className?: string }) {
  return (
    <svg
      viewBox={LOGO_VIEWBOX}
      role="img"
      aria-label="Hector Footwear"
      // A whisper of outline so the hairlines survive at header size; more makes the logo look bold.
      fill="currentColor"
      stroke="currentColor"
      strokeWidth={1.2}
      fillRule="evenodd"
      className={cn("block h-[18px] w-auto shrink-0 sm:h-6", inverted ? "text-white" : "text-ink", className)}
    >
      <path d={LOGO_PATH} />
    </svg>
  );
}

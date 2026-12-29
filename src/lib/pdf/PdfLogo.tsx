import { Path, Svg } from "@react-pdf/renderer";
import { LOGO_PATHS, LOGO_RATIO, LOGO_VIEWBOX } from "@/lib/logoPaths";

export function PdfLogo({ height, color = "#121212" }: { height: number; color?: string }) {
  return (
    <Svg viewBox={LOGO_VIEWBOX} style={{ height, width: height * LOGO_RATIO }}>
      {LOGO_PATHS.map((d) => (
        <Path key={d} d={d} fill={color} fillRule="evenodd" stroke={color} strokeWidth={1.5} />
      ))}
    </Svg>
  );
}

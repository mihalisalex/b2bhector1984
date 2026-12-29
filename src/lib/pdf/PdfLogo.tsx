import { Path, Svg } from "@react-pdf/renderer";
import { LOGO_PATH, LOGO_RATIO, LOGO_VIEWBOX } from "@/lib/logoPaths";

export function PdfLogo({ height, color = "#121212" }: { height: number; color?: string }) {
  return (
    <Svg viewBox={LOGO_VIEWBOX} style={{ height, width: height * LOGO_RATIO }}>
      <Path d={LOGO_PATH} fill={color} fillRule="evenodd" stroke={color} strokeWidth={0.8} />
    </Svg>
  );
}

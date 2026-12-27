import { encode } from "uqr";

/** A QR code. Always black on white with its empty border, also in the dark theme, or cameras can't read it. */
export function QR({ text, label, className = "" }: { text: string; label: string; className?: string }) {
  const { size, data } = encode(text, { ecc: "M", border: 4 });
  const d = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className={`bg-white ${className}`}><path d={d} fill="#000" /></svg>;
}

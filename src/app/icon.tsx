import { ImageResponse } from "next/og";

// Plain lettering only. Replace it with your own icon if you like.
export const size = { width: 512, height: 512 };
export const contentType = "image/png";
export default function Icon() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", background: "#ffc531", color: "#2a1c00", fontSize: 190, fontWeight: 800, lineHeight: 0.95 }}>
      <span style={{ fontSize: 118 }}>Student</span><span style={{ fontSize: 112 }}>Connect</span>
    </div>, size);
}

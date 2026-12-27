import { COLLEGE } from "@/college/college";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "Student Connect", short_name: "Student Connect",
    description: `Clubs, auditions, events, question papers and chat for ${COLLEGE.name}.`,
    start_url: "/", display: "standalone", background_color: "#ffffff", theme_color: "#ffffff",
    icons: [{ src: "/icon", sizes: "512x512", type: "image/png" }],
  };
}

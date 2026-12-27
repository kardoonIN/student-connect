import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";

/** Only shows the way. A locked post has no powers in any rule, so nothing here depends on this. */
export default async function CouncilLayout({ children }: LayoutProps<"/council">) {
  if ((await getViewer())?.locked) redirect("/two-step");
  return children;
}

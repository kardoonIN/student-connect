import Link from "next/link";
import { Empty, Page } from "@/components/ui";

export default function NotFound() {
  return <Page title="We can't find that page"><Empty action={<Link href="/" className="btn">Go to Home</Link>}>It may have been removed, or the link may be wrong.</Empty></Page>;
}

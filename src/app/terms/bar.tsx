"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** One line above the page about this person's account. Stays away on the page it leads to. */
export function Bar({ link, children }: { link?: [href: string, text: string]; children: ReactNode }) {
  return usePathname() === link?.[0] ? null : (
    <div className="account-bar gutter pb-4"><div className="card flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4">
      <p className="min-w-52 flex-1 font-medium">{children}</p>{link && <Link href={link[0]} className="btn btn-small">{link[1]}</Link>}
    </div></div>
  );
}

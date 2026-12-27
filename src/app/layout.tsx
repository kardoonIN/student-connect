import { COLLEGE } from "@/college/college";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import Link from "next/link";
import { Asker } from "@/components/ask";
import { Avatar } from "@/components/avatar";
import { Celebration } from "@/components/form";
import { Icon } from "@/components/icons";
import { AppWelcome } from "@/components/app-welcome";
import { Dock, Main, TopBar, type Item } from "@/components/nav";
import { unreadAlerts } from "@/lib/alerts";
import { getViewer } from "@/lib/auth";
import { wishFromApp } from "@/lib/birthdays";
import { unreadChats } from "@/lib/chat";
import { getDb } from "@/lib/db";
import { remindToday } from "@/lib/events";
import { lookNow } from "@/lib/look";
import { BirthdayMoment } from "./birthdays/moment";
import { Bar } from "./terms/bar";
import "./globals.css";

// Hindi text falls back to the phone's own Devanagari font until the Hindi version is built.
const text = Figtree({ variable: "--font-app", subsets: ["latin"] });
const show = Bricolage_Grotesque({ variable: "--font-show", subsets: ["latin"], axes: ["opsz"] });

export const metadata: Metadata = {
  title: { default: "Student Connect", template: "%s | Student Connect" },
  description: `Clubs, auditions, events, question papers and chat for students and alumni of ${COLLEGE.name}.`,
};
const BARS = { light: "#ffffff", dark: "#000000" };
export async function generateViewport(): Promise<Viewport> {
  const look = await lookNow();
  return { viewportFit: "cover", themeColor: look === "auto" ? [{ media: "(prefers-color-scheme: light)", color: BARS.light }, { media: "(prefers-color-scheme: dark)", color: BARS.dark }] : BARS[look] };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const v = await getViewer(), look = await lookNow();
  if (v) remindToday(getDb(), v);
  const unread = v ? unreadAlerts(getDb(), v) : 0;
  const items: Item[] = [
    { href: "/", label: "Home", icon: "home" }, { href: "/campus", label: "Campus", icon: "campus" }, { href: "/together", label: "Together", icon: "together" },
    { href: "/study", label: "Study", icon: "study" }, { href: "/chat", label: "Chat", icon: "chat", count: unreadChats(getDb(), v) },
  ];
  return (
    <html lang="en" data-look={look} className={`${text.variable} ${show.variable} antialiased`}>
      <body className="min-h-dvh">
        <a href="#main" className="btn sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50">Skip to content</a>
        <TopBar items={items} landing={!v} tools={v ? <>
          <span className="glass flex rounded-full">
            <Link href="/search" aria-label="Search" className="grid size-11 place-items-center rounded-full max-md:group-data-home/top:hidden md:size-12"><Icon name="search" /></Link>
            <Link href="/notifications" aria-label={unread ? `Alerts, ${unread} new` : "Alerts"} className="relative grid size-11 place-items-center rounded-full md:size-12">
            <Icon name="bell" />{unread > 0 && <span className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-hot px-1 text-xs font-bold text-on-hot">{unread}</span>}
            </Link>
          </span>
          <Link href="/me" aria-label={`${v.user.name}, my page`} className="rounded-full max-md:not-group-data-root/top:hidden md:[&>span]:size-12!"><Avatar id={v.user.id} name={v.user.name} size={44} /></Link>
        </> : <><Link href="/search" aria-label="Search" className="glass grid size-11 place-items-center rounded-full"><Icon name="search" /></Link><Link href="/signin" className="btn btn-small">Sign in</Link></>} />
        <Main landing={!v}>
          {v && (v.user.suspended ? <Bar>Your account is suspended. Please speak to the student council.</Bar>
            : !v.user.email_ok ? <Bar link={["/verify", "Enter the code"]}>We sent a code to your email. Enter it to finish signing up.</Bar>
            : !v.user.terms_at ? <Bar link={["/terms", "Read the rules"]}>We have new rules of use. Please read and accept them once.</Bar>
            : !v.user.verified && <Bar>The council is checking your account. You can look around now. Chat, applications and papers open once you are confirmed.</Bar>)}
          {children}
        </Main>
        <Celebration />
        <Asker />
        <AppWelcome />
        {v && <BirthdayMoment key={v.user.id} name={v.user.name.split(" ")[0]} show={wishFromApp(getDb(), v)} />}
        <Dock items={items} />
      </body>
    </html>
  );
}

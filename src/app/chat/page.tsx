import type { Metadata } from "next";
import { Thing } from "@/components/club";

export const metadata: Metadata = { title: "Chat" };

/** Wide screens show this beside the list. Phones show only the list. */
export default function NoChatOpen() {
  return <div className="grid h-full place-content-center justify-items-center gap-4 p-8 text-center"><Thing name="chat" small={false} className="w-52" /><p className="max-w-[26ch] text-lg text-soft">Choose a chat to read it and write in it.</p></div>;
}

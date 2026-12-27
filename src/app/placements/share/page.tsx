import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NoAccess, Page } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { todayIST } from "@/lib/format";
import { canSharePlacement } from "@/lib/permissions";
import { getPlacement, OFFER_WAYS } from "@/lib/placements";
import { OfferForm, type Start } from "./offer-form";

export const metadata: Metadata = { title: "Share your placement" };

export default async function Share({ searchParams }: PageProps<"/placements/share">) {
  const v = await requireViewer(), { id } = await searchParams, thisYear = Number(todayIST().slice(0, 4));
  if (!canSharePlacement(v)) return <NoAccess>You can share your placement after the student council confirms your account.</NoAccess>;
  const p = id ? getPlacement(getDb(), v, Number(id)) : null;
  if (id && !p?.mine) notFound();
  const start: Start = p ? { ...p, pay: p.pay === null ? "" : String(p.kind === "job" ? p.pay / 100000 : p.pay) }
    : { kind: "job", company: "", role: "", year: v.user.passout_year ?? thisYear, pay: "", way: "campus", rounds: "", tips: "" };
  return (
    <Page title={p ? "Change your placement" : "Share your placement"} intro="Students and alumni with a confirmed account see this with your name. You can change or remove it at any time.">
      <OfferForm start={start} ways={Object.entries(OFFER_WAYS)} thisYear={thisYear} />
    </Page>
  );
}

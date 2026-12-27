import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, Field, Submit } from "@/components/form";
import { Empty, Page } from "@/components/ui";
import { getDb } from "@/lib/db";
import { resetFor } from "@/lib/reset";
import { setPassword } from "./actions";

export const metadata: Metadata = { title: "Set a new password", robots: { index: false }, referrer: "no-referrer" };

export default async function Reset({ params }: PageProps<"/reset/[token]">) {
  const { token } = await params, r = resetFor(getDb(), token);
  if (!r) return <Page title="This link does not work"><Empty action={<Link href="/signin" className="btn">Go to sign in</Link>}>It has expired or was already used. Ask the General Secretary for a new one.</Empty></Page>;
  return (
    <Page title="Set a new password" intro={`For ${r.name}. You will be signed out on every other device.`}>
      <ActionForm action={setPassword} className="grid gap-6">
        <input type="hidden" name="token" value={token} />
        <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={8} required hint="At least 8 characters." />
        <Submit className="min-h-14 text-lg">Set password and sign in</Submit>
      </ActionForm>
    </Page>
  );
}

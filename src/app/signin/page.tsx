import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { ActionForm, Field, Submit } from "@/components/form";
import { Page, Section } from "@/components/ui";
import { demoAllowed, stepIsOpen } from "@/lib/auth";
import { all, getDb, type User } from "@/lib/db";
import { whoLine } from "@/lib/format";
import { signIn, signInAsSample } from "./actions";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function SignIn({ searchParams }: PageProps<"/signin">) {
  if (await stepIsOpen()) redirect("/two-step");
  const { next } = await searchParams, back = <input type="hidden" name="next" value={typeof next === "string" ? next : ""} />;
  const samples = demoAllowed() ? all<User & { posts: string | null }>(getDb(),
    `select u.*, (select group_concat(coalesce(r.title, r.role) || coalesce(', ' || c.name, ''), '; ') from roles r left join clubs c on c.id = r.club_id
       where r.user_id = u.id and (r.ends_at is null or datetime(r.ends_at) > datetime('now'))) posts
     from users u where email like '%@sample.test' order by id`) : [];
  return (
    <Page title="Sign in" intro={<>New here? <Link className="link" href="/register">Create your account</Link></>}>
      <ActionForm action={signIn} className="mb-12 grid gap-6">
        {back}
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        <Submit className="min-h-14 text-lg">Sign in</Submit>
        <details><summary className="link inline-flex min-h-11 list-none items-center [&::-webkit-details-marker]:hidden">Forgot your password?</summary><p className="mt-1">Meet the General Secretary with your college ID. They can give you a one-time link to set a new password.</p></details>
      </ActionForm>
      {samples.length > 0 && (
        <Section title="Try it as a sample person">
          <p className="hint mb-4">These people are made up. This list shows only on a development computer.</p>
          <ul className="rows">
            {samples.map(u => (
              <li key={u.id}><form action={signInAsSample} className="flex items-center justify-between gap-4">
                {back}<input type="hidden" name="id" value={u.id} />
                <Avatar id={u.id} name={u.name} />
                <span className="min-w-0 flex-1"><b>{u.name}</b><span className="hint block">{u.posts ?? (u.verified ? "Normal account" : "Not confirmed yet")}. {whoLine(u)}</span></span>
                <button className="btn btn-line btn-small shrink-0">Use<span className="sr-only"> {u.name}</span></button>
              </form></li>
            ))}
          </ul>
        </Section>
      )}
    </Page>
  );
}

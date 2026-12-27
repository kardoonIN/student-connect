import { COLLEGE } from "@/college/college";
import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/ui";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create your account" };

export default function Register() {
  return (
    <Page wide title="Create your account" intro={<>For {COLLEGE.name} students and alumni. Already joined? <Link className="link" href="/signin">Sign in</Link></>}>
      <RegisterForm />
    </Page>
  );
}

"use server";
import { act, type Result } from "@/lib/act";
import { acceptRules } from "@/lib/signup";

export async function accept(): Promise<Result> { return act(acceptRules); }

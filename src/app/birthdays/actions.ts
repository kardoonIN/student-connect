"use server";
import { act, type Result } from "@/lib/act";
import { wish, wishSeen } from "@/lib/birthdays";

export async function sendWish(_: Result, form: FormData): Promise<Result> { return act((db, v) => wish(db, v, form)); }
export async function closeWish() { return act((db, v) => wishSeen(db, v)); }

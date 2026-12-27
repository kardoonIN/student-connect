"use server";
import { act, type Result } from "@/lib/act";
import { markAlertsRead, saveWants, tidyAlerts } from "@/lib/alerts";

export async function markRead(ids: number[]) { if (Array.isArray(ids)) await act((db, v) => markAlertsRead(db, v, ids)); }
export async function tidy(_: Result, form: FormData) { return act((db, v) => tidyAlerts(db, v, form)); }
export async function wants(_: Result, form: FormData) { return act((db, v) => saveWants(db, v, form)); }

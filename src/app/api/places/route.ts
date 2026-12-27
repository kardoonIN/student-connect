import type { NextRequest } from "next/server";
import { findPlaces } from "@/lib/places";

/** Public names of towns. Says nothing about people, so it needs no sign-in and a browser may keep the answer. */
export function GET(request: NextRequest) {
  return Response.json(findPlaces(request.nextUrl.searchParams.get("q") ?? ""), { headers: { "Cache-Control": "public, max-age=604800" } });
}

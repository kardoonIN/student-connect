import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { exportData } from "@/lib/people";

export async function GET() {
  const v = await getViewer();
  if (!v) return Response.json({ error: "Sign in to download your data." }, { status: 401 });
  return new Response(JSON.stringify(exportData(getDb(), v), null, 2), {
    headers: { "content-type": "application/json; charset=utf-8", "content-disposition": 'attachment; filename="student-connect-my-data.json"', "cache-control": "private, no-store" },
  });
}

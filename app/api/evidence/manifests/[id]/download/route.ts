import { NextResponse } from "next/server";
import { audit, getDb } from "@/lib/db";
import { ApiError, handleApiError, requireApiUser } from "@/lib/http";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const db = getDb();
    const row = db
      .prepare("SELECT id, manifest_json AS manifestJson, digest FROM ev_manifests WHERE id = ? AND workspace_id = ?")
      .get(id, user.workspaceId) as { id: string; manifestJson: string; digest: string } | undefined;
    if (!row) throw new ApiError(404, "Evidence pack not found.");
    audit(db, user.workspaceId, user.id, "evidence.manifest.download", "ev_manifest", id);
    return new NextResponse(row.manifestJson, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="evidence-pack-${id.slice(0, 8)}.json"`,
        "Cache-Control": "no-store"
      }
    });
  } catch (error) {
    return handleApiError(error);
  }
}

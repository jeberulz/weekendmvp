import type { QueryCtx } from "../_generated/server";

export async function suppliedArchive(ctx: Pick<QueryCtx, "db">, revision: { ideaId: string; submissionKey: string | null }) {
  if (!revision.submissionKey?.startsWith("manual:supplied_")) return null;
  const submissionId = revision.submissionKey.slice("manual:".length);
  const archive = await ctx.db.query("editorial_supplied_research")
    .withIndex("by_submissionId", q => q.eq("submissionId", submissionId)).unique();
  return archive?.ideaId === revision.ideaId ? archive : null;
}

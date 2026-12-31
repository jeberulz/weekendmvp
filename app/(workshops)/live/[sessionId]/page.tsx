import { notFound } from "next/navigation";
import { Q1_SESSIONS } from "@/lib/live/q1";
import { snapshot, metadataFor, WorkshopPage } from "../live-hub-data";

export const instant = false;
type Props = { params: Promise<{ sessionId: string }> };

async function select({ params }: Props) {
  const { sessionId } = await params;
  const detail = Q1_SESSIONS.find((s) => s.id === sessionId);
  if (!detail) notFound();
  return { hub: await snapshot(), detail };
}
export async function generateMetadata(props: Props) {
  return metadataFor(await select(props));
}
export default async function WorkshopDetailPage(props: Props) {
  return WorkshopPage(await select(props));
}

import { redirect } from "next/navigation";
import { isWorkshopTheme, Q1_SESSIONS } from "@/lib/live/q1";
import { workshopPath } from "@/lib/live/workshop-links";
import { snapshot, metadataFor, WorkshopPage } from "./live-hub-data";

export const instant = false;
type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function select({ searchParams }: Props) {
  const query = await searchParams;
  // Existing Luma listings use topic links with the exact session in utm_content.
  // Keep the campaign but never let a generic theme substitute the next date.
  if (query.utm_source === "luma" && typeof query.utm_content === "string") {
    const session = Q1_SESSIONS.find((s) => s.id === query.utm_content);
    if (session) {
      const params = new URLSearchParams();
      for (const [name, value] of Object.entries(query)) {
        if (name !== "theme" && typeof value === "string")
          params.set(name, value);
      }
      redirect(workshopPath(session.id) + "?" + params);
    }
  }
  const theme = isWorkshopTheme(query.theme) ? query.theme : undefined;
  return { hub: await snapshot(), theme };
}
export async function generateMetadata(props: Props) {
  return metadataFor(await select(props));
}
export default async function LiveHubPage(props: Props) {
  return WorkshopPage(await select(props));
}

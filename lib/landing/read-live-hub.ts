import { join } from "node:path";
import { createReader } from "@keystatic/core/reader";
import {
  landingContentDirectory,
  landingEditorConfig,
} from "@/keystatic.config";

function liveHubReader(root: string) {
  return createReader(
    join(root, landingContentDirectory),
    landingEditorConfig("local"),
  ).singletons["live-hub"];
}

export type LiveHubCopy = Awaited<
  ReturnType<ReturnType<typeof liveHubReader>["readOrThrow"]>
>;
export type LiveHubSection = LiveHubCopy["sections"][number];

export function validateLiveHub(copy: LiveHubCopy) {
  const kinds = new Set(copy.sections.map((block) => block.discriminant));
  if (copy.sections.length !== 3 || kinds.size !== 3) {
    throw new Error("Live hub requires one of each editorial section");
  }
  return copy;
}

export async function readLiveHub(root = process.cwd()) {
  return validateLiveHub(await liveHubReader(root).readOrThrow());
}

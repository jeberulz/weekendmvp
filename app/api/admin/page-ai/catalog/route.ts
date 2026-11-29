import { configuredEditorMode, editorAccessAllowed } from "@/lib/landing/editor-server";
import { generateInput } from "@/lib/landing-ai/blocks";
import { describeLandingBlocks } from "@/lib/landing-ai/catalog-server";
import { editorStore } from "@/lib/landing-ai/editor-store";
import { isSameOrigin, privateJson, privateNotFound } from "@/lib/landing-ai/http";
import { DraftStorageError } from "@/lib/landing-ai/storage";

const catalogInput = generateInput.pick({ page: true, branch: true });

export async function POST(request: Request) {
  const mode = configuredEditorMode();
  if (!mode || !(await editorAccessAllowed())) return privateNotFound();
  if (!isSameOrigin(request)) return privateJson({ error: "Use the signed-in page editor to load draft sections." }, 403);

  const parsed = catalogInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return privateJson({ error: "Select a valid page and draft branch." }, 400);

  const { page, branch } = parsed.data;
  try {
    const store = await editorStore(mode, branch);
    const { document } = await store.read(page);
    return privateJson({ blocks: describeLandingBlocks(page, document) });
  } catch (error) {
    if (error instanceof DraftStorageError) return privateJson({ error: error.message }, error.status);
    return privateJson({ error: "Draft sections could not be loaded. Try again." }, 502);
  }
}

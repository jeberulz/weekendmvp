import { renderMarkdown } from "@/lib/editorial/markdown/render";

/**
 * Activated editorial text is CommonMark/GFM, never executable MDX.
 *
 * All element styling lives in `renderMarkdown` (lib/editorial/markdown/render),
 * which mirrors the legacy idea-page component map
 * (components/ideas/mdx-light.tsx). This wrapper is intentionally plain: the
 * old arbitrary-variant classes ([&_pre] etc.) would override CopyablePre's
 * own background.
 */
export function SafeEditorialBody({ markdown }: { markdown: string }) {
  const { node } = renderMarkdown(markdown, { idPrefix: "idea" });
  return <div>{node}</div>;
}

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";

import { renderMarkdown, safeHref } from "@/lib/editorial/markdown/render";

function html(markdown: string, options: Parameters<typeof renderMarkdown>[1] = {}) {
  const result = renderMarkdown(markdown, options);
  return { markup: renderToStaticMarkup(<>{result.node}</>), notices: result.notices, claimsShown: result.claimsShown };
}

describe("safe preview: nothing executes", () => {
  const hostile = [
    "<script>window.__pwned = 1</script>",
    '<img src=x onerror="window.__pwned=1">',
    '<svg onload="alert(1)"></svg>',
    '<iframe src="https://evil.example/"></iframe>',
    '<a href="javascript:alert(1)">x</a>',
    '<div style="position:fixed;inset:0">overlay</div>',
    "<!-- hidden comment -->",
  ];

  test.each(hostile)("raw HTML is shown as text: %s", (payload) => {
    const { markup, notices } = html(`## The Problem\n\n${payload}\n`);
    expect(markup).not.toMatch(/<(script|img|svg|iframe|div style)/i);
    // Event-handler attributes on a real tag (escaped text like &lt;img onerror is fine).
    expect(markup).not.toMatch(/<[a-z][^<>]*\son[a-z]+=/i);
    expect(markup).toContain("&lt;");
    expect(markup).not.toContain('href="javascript:');
    expect(notices.some((notice) => notice.kind === "raw_markup")).toBe(true);
  });

  test("MDX expressions, components and ESM stay literal text", () => {
    const { markup } = html(
      "The core loop is {post, claim, confirm} and {12345 + 67890}.\n\n<Callout type=\"tip\">Hi</Callout>\n\nimport Evil from './evil'\n\nexport const x = 1",
    );
    expect(markup).toContain("{12345 + 67890}");
    expect(markup).not.toContain("80235");
    expect(markup).toContain("{post, claim, confirm}");
    expect(markup).toContain("&lt;Callout");
    expect(markup).toContain("import Evil from");
    expect(markup).not.toMatch(/<callout/i);
  });

  test("links keep an href only for public http(s) and mailto", () => {
    expect(safeHref("https://paynudge.example/pricing")).toBe("https://paynudge.example/pricing");
    expect(safeHref("mailto:hello@example.com")).toBe("mailto:hello@example.com");
    for (const url of ["javascript:alert(1)", "data:text/html,hi", "vbscript:x", "https://u:p@host.example/", "http://localhost:3000/admin", "http://169.254.169.254/latest"]) {
      expect(safeHref(url), url).toBeNull();
    }
    const { markup, notices } = html(
      "[ok](https://site.example/a) [bad](javascript:alert(1)) [creds](https://u:p@site.example) [ref][r]\n\n[r]: data:text/html,boom",
    );
    expect(markup).toContain('href="https://site.example/a"');
    expect(markup).toContain('rel="noopener noreferrer nofollow"');
    expect(markup).toContain("(opens in new tab)");
    expect(markup).not.toMatch(/href="(javascript|data):/);
    expect(markup).not.toContain("u:p@");
    expect(notices.filter((notice) => notice.kind === "unsafe_link")).toHaveLength(3);
  });

  test("images are never fetched", () => {
    const { markup, notices } = html("![tracking pixel](https://tracker.example/p.gif)\n\n![ref image][img]\n\n[img]: https://tracker.example/q.gif");
    expect(markup).not.toMatch(/<img/i);
    expect(markup).not.toContain("tracker.example");
    expect(markup).toContain("Image not loaded in preview: tracking pixel");
    expect(notices.filter((notice) => notice.kind === "image_not_loaded")).toHaveLength(2);
  });

  test("code fences are preserved literally, including markup inside them", () => {
    const { markup } = html("```html\n<script>alert(1)</script>\n{x}\n```");
    // The code text is still escaped literal text, never a real tag.
    expect(markup).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(markup).toContain("{x}");
    expect(markup).not.toMatch(/<script/i);
    // Fenced blocks render through the legacy CopyablePre (WP111): copy
    // button, white rounded card, wrapped text — and no language label.
    expect(markup).toContain('aria-label="Copy to clipboard"');
    expect(markup).toContain("whitespace-pre-wrap");
    expect(markup).toContain("bg-[#f5f2ed]");
    expect(markup).not.toContain("<figcaption");
  });

  test("hostile nesting is depth-limited instead of exhausting the stack", () => {
    const deep = `${"> ".repeat(400)}deep`;
    const { markup, notices } = html(deep);
    expect(markup).toContain("deep");
    expect(notices.some((notice) => notice.kind === "depth_limited")).toBe(true);
  });

  test("bidirectional controls stay inert text", () => {
    const rlo = String.fromCodePoint(0x202e);
    const { markup } = html(`Invoice ${rlo}gnp.exe`);
    expect(markup).toContain(`Invoice ${rlo}gnp.exe`);
  });
});

describe("preview structure", () => {
  test("article headings never produce a second h1; tables keep header semantics", () => {
    const { markup } = html("# Top\n\n## The Problem\n\n| A | B |\n|---|--:|\n| 1 | 2 |");
    expect(markup).not.toContain("<h1");
    // h2 ids use the legacy section ids (WP111), not the preview prefix.
    expect(markup).toContain('<h2 id="section-top"');
    expect(markup).toContain('<h2 id="section-problem"');
    expect(markup).toContain(
      '<th scope="col" class="text-left px-5 py-4 text-xs font-mono text-neutral-500 uppercase tracking-wider">A</th>',
    );
    expect(markup).toContain('<td class="px-5 py-4 text-neutral-600 text-right">2</td>');
  });

  test("claim anchors become labelled buttons next to highlighted text", () => {
    const { markup, claimsShown } = html("Freelancers spend about 6 hours a week chasing late payments, the survey says.", {
      claims: [{ id: "clm-1", anchorText: "spend about 6 hours a week chasing late payments", label: "6 hours a week" }],
    });
    expect(markup).toContain('<mark data-claim-id="clm-1">spend about 6 hours a week chasing late payments</mark>');
    expect(markup).toContain("Show evidence for claim: 6 hours a week");
    expect(claimsShown).toEqual(["clm-1"]);
  });

  test("task lists and footnotes are readable without colour or images", () => {
    const { markup } = html("- [x] done\n- [ ] todo\n\nA claim.[^1]\n\n[^1]: The source.");
    expect(markup).toContain("Done: ");
    expect(markup).toContain("Not done: ");
    expect(markup).toContain('aria-label="Footnotes"');
    expect(markup).toContain("The source.");
  });

  test("a large article renders in reasonable time", () => {
    const section = "## The Problem\n\n" + "A sentence about the problem that repeats. ".repeat(40) + "\n\n";
    const big = section.repeat(120);
    const started = Date.now();
    const { markup } = html(big);
    expect(markup.length).toBeGreaterThan(100_000);
    expect(Date.now() - started).toBeLessThan(3_000);
  });
});

describe("legacy idea-page treatment (WP111)", () => {
  test("h2s get the legacy section ids the sidebar links to", () => {
    const { markup } = html("## AI Prompts to Build This\n\n## The Problem\n\n## A Custom Section\n\n### Scorecard");
    expect(markup).toContain('<h2 id="section-prompts"');
    expect(markup).toContain('<h2 id="section-problem"');
    expect(markup).toContain('<h2 id="section-a-custom-section"');
    // h3-h6 keep the prefixed ids (only h2s are sidebar targets).
    expect(markup).toContain('<h3 id="preview-scorecard"');
  });

  test("h2/h3/h4 carry the legacy idea-page classes", () => {
    const { markup } = html("## The Problem\n\n### Scorecard\n\n#### Value ladder");
    expect(markup).toContain('class="text-2xl font-medium text-black tracking-tight mt-12 mb-6 scroll-mt-[7.5rem]"');
    expect(markup).toContain('class="text-lg text-black font-medium mt-8 mb-3 scroll-mt-[7.5rem]"');
    expect(markup).toContain('class="text-base text-black font-medium mt-6 mb-2"');
  });

  test("paragraphs, lists and quotes carry the legacy idea-page classes", () => {
    const { markup } = html("Intro with **bold** and *italic*.\n\n- one\n- two\n\n> A quoted source title.\n\n---\n\n`inline` code.");
    expect(markup).toContain('<p class="text-neutral-600 leading-relaxed mb-6">');
    expect(markup).toContain(
      '<ul class="space-y-3 text-neutral-600 leading-relaxed mb-6 list-disc pl-5 marker:text-neutral-400">',
    );
    expect(markup).toContain('<li class="pl-1">');
    expect(markup).toContain(
      '<blockquote class="border-l-2 border-black/15 pl-4 italic text-neutral-500 mb-6">',
    );
    expect(markup).toContain('<hr class="border-neutral-200 my-12"');
    expect(markup).toContain('<strong class="text-black font-medium">bold</strong>');
    expect(markup).toContain('<em class="text-neutral-700">italic</em>');
    expect(markup).toContain(
      '<code class="font-mono text-[0.85em] break-words text-neutral-800 bg-black/5 border border-black/10 rounded px-1.5 py-0.5">inline</code>',
    );
  });

  test("fenced code blocks get the copy button and the wrapped card", () => {
    const { markup } = html("```text\nBuild the thing in a weekend.\n```");
    expect(markup).toContain('aria-label="Copy to clipboard"');
    expect(markup).toContain("whitespace-pre-wrap");
    expect(markup).toContain("bg-[#f5f2ed]");
    expect(markup).toContain("rounded-3xl");
    expect(markup).toContain("Build the thing in a weekend.");
    expect(markup).not.toContain("<figcaption");
  });

  test("tables render the legacy rounded bordered card with styled cells", () => {
    const { markup } = html("| Metric | Score |\n|---|---:|\n| Opportunity | 8 |");
    expect(markup).toContain('class="overflow-x-auto rounded-xl border border-neutral-200 mb-8');
    expect(markup).toContain('<table class="w-full text-sm">');
    expect(markup).toContain('<thead class="border-b border-neutral-200 bg-neutral-100">');
    expect(markup).toContain('<tbody class="divide-y divide-neutral-200">');
    expect(markup).toContain(
      '<th scope="col" class="text-left px-5 py-4 text-xs font-mono text-neutral-500 uppercase tracking-wider">Metric</th>',
    );
    expect(markup).toContain('<td class="px-5 py-4 text-neutral-600">Opportunity</td>');
    expect(markup).toContain('<td class="px-5 py-4 text-neutral-600 text-right">8</td>');
    // Accessibility from the safe renderer is unchanged.
    expect(markup).toContain('role="region"');
    expect(markup).toContain('aria-label="Table: Metric, Score"');
  });

  test("links keep the safe href behaviour and gain the legacy anchor class", () => {
    const { markup } = html("[ok](https://site.example/a)");
    expect(markup).toContain('href="https://site.example/a"');
    expect(markup).toContain(
      'class="text-black underline underline-offset-2 break-words hover:text-neutral-600 transition-colors"',
    );
  });
});

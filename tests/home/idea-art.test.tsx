// @vitest-environment node

import { renderToStaticMarkup } from "react-dom/server";
import { load } from "cheerio";
import { expect, test } from "vitest";
import { IdeaArt } from "@/components/home/IdeaArt";

test("the release-gated Recraft cover uses its guarded URL and the catalogue crop", () => {
  function card(src: string) {
    return load(renderToStaticMarkup(<IdeaArt src={src} sizes="350px" />));
  }
  const src = "/image/og/idea/editorial-test-cover.png";
  const editorial = card(src);
  expect(editorial("img").attr("src")).toBe(src);
  expect(editorial("img").parent().attr("class")).toContain("top-[-34%]");
  const catalogue = card("/image/og/idea/phone-neck-score-app.png");
  expect(catalogue("img").attr("src")).toContain("/_next/image?");
  expect(catalogue("img").parent().attr("class")).toBe(editorial("img").parent().attr("class"));
});

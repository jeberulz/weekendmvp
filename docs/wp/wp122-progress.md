# WP122 · Reviewed articles

## 22 December 2026 · Setup

The release checkout starts from `2ded03b6`, matching the public reader. The original workspace contains unrelated changes. Use the existing Git-backed article workflow. Keep the release switch and idea catalogue unchanged. Check exact copies, page and card responses, article index, sitemap and hub links.

## 22 December 2026 · WP122-S1

The five article bodies match the approved copy exactly. Added dates and accessible descriptions of the final share cards. The manifest preserves all 106 prior entries. Added five hub references and recorded the December batch in the article queue.

The production dependency check failed on the existing parse5 7.3.0. A separate commit pins the [patched version](https://github.com/advisories/GHSA-wp8c-jm64-5g84) at 8.1.1. Only the parser and its nested entities package changed in the lockfile. A clean Node 22 install, Cheerio parsing, MDX rendering and the high severity production audit passed. The audit still reports seven moderate findings and one low finding.

## 22 December 2026 · WP122-S2 rehearsal

Backed up the live article inventory after matching the public reader to first-squirrel-244. All 106 rows were distinct from the new slugs. The article dry run prepared 111 entries. Use only the five approved records for the live update. An anonymous local deployment returned all five records unchanged after individual article upserts. A production build on loopback passed all five checks for article text, dates, image descriptions, canonical URLs, share cards, index links, audience or tool links and sitemap entries. The sitemap listed 111 article URLs. Server trace checks passed.

After deployment, check the exact public commit and backend, insert only the five missing article rows, compare existing records to the backup and verify the five canonical pages and cards. No managed editorial activation or newsletter send.

import { randomBytes } from "node:crypto";

// The fragment never reaches HTTP logs. Exchange it before loading the app,
// on an isolated page with no analytics, third-party scripts or resources.
export function GET() {
  const nonce = randomBytes(18).toString("base64");
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Opening My workshops</title><p>Opening your workshops…</p>
    <noscript>Enable JavaScript and reopen the link in your booking email.</noscript>
    <script nonce="${nonce}">
    const token=location.hash.slice(1);
    history.replaceState(null,"",location.pathname);
    fetch("/api/live/my",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({kind:"exchange",token})}).then(response=>{
      if(!response.ok)throw Error();
      location.replace("/live/my-workshops");
    }).catch(()=>{document.querySelector("p").textContent="We couldn’t open this link. Try the My workshops link in your latest booking or reminder email."})
    </script></html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'`,
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
      },
    },
  );
}

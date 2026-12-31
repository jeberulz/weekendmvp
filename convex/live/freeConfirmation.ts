"use node";

import artwork from "./confirmation-images.json";
import { Q1_SESSIONS } from "../../lib/live/q1";

type Session = {
  startsAt: string;
  endsAt: string;
  title: string;
  agendaTitle?: string;
  joinUrl: string;
  times: { local?: string };
};

const ink = "#1a1814";
const accent = "#a84a00";
const paper = "#fbf5ed";
const rule = "#d8c8b2";
const serif = "Georgia,'Times New Roman',serif";
const sans = "Arial,Helvetica,sans-serif";
const table =
  '<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="width:100%;border-spacing:0">';
const label = `font:700 13px/1.3 ${sans};letter-spacing:1.5px;text-transform:uppercase;color:${accent}`;
const heading = `margin:0;font:700 30px/1.1 ${serif};letter-spacing:-1px;color:${ink}`;

function escape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Use the current room schedule, never the original date embedded in a session ID.
function london(options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-GB", {
    ...options,
    timeZone: "Europe/London",
  });
}
const date = london({ dateStyle: "full" });
const weekday = london({ weekday: "long" });
const month = london({ month: "short" });
const day = london({ day: "numeric" });
const clock = london({ hour: "numeric", minute: "2-digit", hour12: true });

function row(session: Session) {
  const start = new Date(session.startsAt);
  const time = clock
    .formatRange(start, new Date(session.endsAt))
    .replace(/:00\b/g, "")
    .replace(/\s*–\s*/g, "–")
    .replace(/\s+/g, " ");
  return {
    title: escape(session.title),
    shortTitle: escape(session.agendaTitle || session.title),
    href: escape(session.joinUrl),
    date: date.format(start),
    day: day.format(start),
    month: month.format(start),
    weekday: weekday.format(start),
    time: `${time} UK time`,
    local: session.times.local ? escape(session.times.local) : "",
  };
}

type ImageName = keyof typeof artwork;
function image(name: ImageName, width: number, alt = "", display = "block") {
  return `<img src="cid:wmvp-${name}" width="${width}" alt="${alt}" style="display:${display};width:${width}px;max-width:100%;height:auto;vertical-align:middle;border:0">`;
}

function schedule(others: ReturnType<typeof row>[]) {
  if (!others.length) return "";
  const [next] = others;
  const sameSlot =
    others.length > 1 &&
    others.every(
      (item) => item.weekday === next.weekday && item.time === next.time,
    );
  const title =
    others.length === 1
      ? "Your other workshop"
      : `Your other ${others.length} workshops`;
  const rows = others
    .map((item) => {
      const when = [sameSlot ? "" : item.time, item.local]
        .filter(Boolean)
        .join("<br>");
      return `<tr>
      <td class="when" width="76" style="border-top:1px solid ${rule};padding:14px 6px 14px 0;font:700 16px/1.3 ${sans};color:${accent};white-space:nowrap">${item.day} ${item.month}</td>
      <td class="topic" style="border-top:1px solid ${rule};padding:14px 8px 14px 0;font:18px/1.22 ${serif};color:${ink}">${item.shortTitle}${when ? `<div style="margin-top:4px;font:14px/1.4 ${sans};color:#50473b;overflow-wrap:anywhere">${when}</div>` : ""}</td>
      <td width="54" align="right" style="border-top:1px solid ${rule};white-space:nowrap"><a href="${item.href}" aria-label="Join ${item.shortTitle} on ${item.date}" style="display:inline-block;padding:14px 0;font:700 14px/1.4 ${sans};color:${ink};text-decoration:underline">Join&nbsp;${image("join", 15, "", "inline-block")}</a></td>
    </tr>`;
    })
    .join("");
  return `<tr><td style="border-top:1px solid #ae977c;padding-top:24px">
    <h2 class="headline" style="${heading}">${title}</h2>
    <p style="margin:6px 0 14px;font:15px/1.4 ${sans};color:#50473b">${sameSlot ? `${next.weekday}s · ${next.time} · Online` : "Online · Use the join link for each date."}</p>
    ${table}${rows}</table>
  </td></tr>`;
}

// The delivery adapter has sorted and checked the HTTPS links. Use nested
// presentation tables and inline styles so the email works without the CSS block.
export function confirmationEmail(sessions: Session[], firstName?: string) {
  const [first, ...others] = sessions.map(row);
  const multiple = others.length > 0;
  const saturday = [first, ...others].every(
    (item) => item.weekday === "Saturday",
  );
  const what = saturday ? "Saturday workshop" : "workshop";
  const count = sessions.length;
  const all = count === Q1_SESSIONS.length ? "all " : "";
  const save =
    count === 1
      ? "Save the date"
      : count === 2
        ? "Save both dates"
        : `Save all ${count} dates`;
  const intro = multiple
    ? `You’re booked for ${all}${count} ${what}s.`
    : `Your free ${what} is confirmed.`;
  const name = firstName?.trim();
  const html = `<!doctype html><html lang="en"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <title>Weekend MVP · Booking confirmed</title>
  <style>
    @media screen and (max-width:480px) {
      .page {padding:0 14px 16px!important}
      .mast {font-size:12px!important}
      .hero {font-size:25px!important;letter-spacing:-1px!important}
      .intro,.copy {font-size:14px!important}
      .feature {padding:14px!important}
      .eyebrow {font-size:11px!important;letter-spacing:1.1px!important}
      .headline {font-size:22px!important;letter-spacing:-.6px!important}
      .tile {padding-right:10px!important}
      .day {font-size:36px!important}
      .month {font-size:15px!important}
      .details {padding-left:0!important;border:0!important}
      .button {padding:12px 10px!important;font-size:14px!important}
      .note {padding-left:12px!important}
      .when {width:48px!important;font-size:13px!important}
      .topic {font-size:16px!important}
      .sign {max-width:85px!important}
    }
  </style></head>
  <body style="margin:0;padding:0;background:#ffffff;color:${ink};font:16px/1.4 ${sans}">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${intro} ${first.date} · ${first.time}. Your calendar file is attached.</div>
  <!--[if mso]><table role="presentation" width="600" align="center"><tr><td><![endif]-->
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" width="100%" bgcolor="${paper}" style="max-width:600px;margin:auto;background:${paper};table-layout:fixed">
  <tr><td class="page" style="padding:0 24px 22px">
    ${table}
    <tr><td style="padding:22px 0;border-bottom:1px solid #cbb89d">
      ${table}<tr><td width="36%">${image("logo", 190, "Weekend MVP")}</td>
      <td align="right" class="mast" style="font:600 16px/1.3 ${sans};color:${ink}">
        <span style="display:inline-block;vertical-align:middle;background:#d4dfc6;border-radius:50%;padding:4px;line-height:1">${image("check", 16)}</span>&nbsp; Booking confirmed
      </td></tr></table>
    </td></tr>
    <tr><td style="padding:24px 0">
      ${table}<tr><td width="51%" style="overflow-wrap:anywhere;word-break:break-word">
        <h1 class="hero" style="margin:0;font:700 38px/1.1 ${serif};letter-spacing:-1.8px;color:${ink}">You’re in${name ? `, <em style="color:${accent};font-weight:400">${escape(name)}.</em>` : "."}</h1>
        <p class="intro" style="margin:12px 0 0;font:20px/1.3 ${sans}">${intro}</p>
      </td><td width="49%">${image("sketch", 270)}</td></tr></table>
    </td></tr>
    <tr><td class="feature" bgcolor="#fffaf4" style="background:#fffaf4;border:1px solid #cdb79a;border-radius:14px;padding:20px">
      <p class="eyebrow" style="margin:0 0 16px;${label}">${multiple ? "First" : "Your"} workshop</p>
      ${table}<tr><td class="tile" valign="top" width="23%" style="padding-right:16px">
        <div style="border:1px solid #ceb699;border-radius:10px;text-align:center">
          <div class="month" style="font:700 23px/1.15 ${serif};text-transform:uppercase;background:#f6ead7;border-radius:10px 10px 0 0;padding:7px 0">${first.month}</div>
          <div class="day" style="font:700 60px/1.1 ${serif};padding:4px 0 9px">${first.day}</div>
        </div>
      </td><td class="details" valign="top" style="border-left:1px solid ${rule};padding-left:16px">
        <h2 class="headline" style="${heading}">${first.title}</h2>
        <p class="copy" style="margin:12px 0 16px;font:17px/1.38 ${sans};overflow-wrap:anywhere">${first.date}<br>${first.time}${first.local ? `<br>${first.local}` : ""}</p>
        <a class="button" href="${first.href}" style="display:inline-block;background:${accent};border-radius:40px;padding:13px 22px;font:700 17px/1.3 ${sans};color:#ffffff;text-decoration:none">Join the ${multiple ? "first " : ""}workshop&nbsp;${image("arrow", 19, "", "inline-block")}</a>
      </td></tr></table>
    </td></tr>
    <tr><td style="padding-top:16px">
      <div style="border-radius:10px;background:#dfe7d4;padding:14px">
      ${table}<tr><td width="32" style="padding:0 12px 0 2px">${image("calendar", 32)}</td>
      <td class="copy" style="padding-left:14px;border-left:1px solid #93a483;font:16px/1.4 ${sans}">
        <strong style="font-size:1.12em">${save}</strong><br>Open the attached weekend-mvp.ics file in your calendar app.
      </td></tr></table>
      </div>
    </td></tr>
    <tr><td style="padding:28px 0">
      ${table}<tr><td width="33%" valign="middle">
        <img src="cid:wmvp-portrait" width="180" alt="John Iseghohi" style="display:block;width:100%;max-width:180px;height:auto;border-radius:12px">
      </td><td class="note" style="padding-left:20px">
        <p class="eyebrow" style="margin:0;${label}">A note from John Iseghohi</p>
        <h2 class="headline" style="${heading};margin:10px 0 14px">See you on <em style="font-weight:400">${first.weekday}.</em></h2>
        <p class="copy" style="margin:0 0 10px;font:17px/1.4 ${sans}">Bring an idea you’d like to test, or follow along with mine. We’ll build something you can show ${first.weekday === "Saturday" ? "by Sunday" : "this week"}.</p>
        <div class="sign">${image("signature", 120, "John")}</div>
      </td></tr></table>
    </td></tr>
    ${schedule(others)}
    </table>
  </td></tr></table>
  <!--[if mso]></td></tr></table><![endif]-->
  </body></html>`;

  // Inline MIME parts let Convex send the artwork without a file system or a
  // request to the website. The calendar remains the sole downloadable file.
  const images = (Object.keys(artwork) as ImageName[])
    .filter((name) => name !== "join" || multiple)
    .map((name) => ({
      filename: name === "portrait" ? "john.jpg" : name + ".png",
      content_type: name === "portrait" ? "image/jpeg" : "image/png",
      content_id: "wmvp-" + name,
      content: artwork[name],
    }));
  return {
    html,
    images,
    seriesSubject: multiple
      ? `You're registered for ${count} free ${what}s`
      : undefined,
  };
}

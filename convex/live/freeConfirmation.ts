"use node";

import artwork from "./confirmation-images.json";
import illustrations from "./workshop-images.json";
import { Q1_SESSIONS } from "../../lib/live/q1";
import {
  workshopNotice,
  type NoticeKind,
} from "../../lib/live/workshop-notices";

type Session = {
  sessionId: string;
  startsAt: string;
  endsAt: string;
  title: string;
  agendaTitle?: string;
  joinUrl: string;
  times: { uk: string; local?: string };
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

// Some clients recolor backgrounds without adjusting the transparent artwork.
// A solid gradient behind the ink keeps the fallback legible in those clients.
function backing(color: string) {
  return `background-color:${color};background-image:linear-gradient(${color},${color})`;
}

// Share the palette between color-scheme clients and Outlook's dark-mode selectors.
// Keep it separate from the mobile rules so unsupported CSS can be discarded.
function darkStyles(prefix = "") {
  const rules = [
    [".canvas", "background:#121110!important"],
    [".sheet", "background:#1b1917!important"],
    [
      ".sheet,.mast,.hero,.intro,.headline,.copy,.day,.month,.topic,.join",
      "color:#fbf5ed!important",
    ],
    [".hero em,.eyebrow,.when,.manage", "color:#ffad70!important"],
    [".slot,.local", "color:#d6c9b9!important"],
    [".feature", "background:#292520!important;border-color:#786550!important"],
    [".month", "background:#42362b!important"],
    [
      ".divider,.date,.details,.when,.topic,.access",
      "border-color:#695a4a!important",
    ],
    [".button", "background:#bc5000!important;color:#ffffff!important"],
    [".save", "background:#303c2c!important"],
    [".save .copy", "color:#edf6e5!important;border-color:#809476!important"],
    // Match the inverted backing to its surrounding panel. A client without
    // filters still shows dark ink on a light surface. Never invert the photo.
    [
      ".ink-art",
      "background:#e4e6e8!important;color:#1a1814!important;filter:invert(1)",
    ],
    [".brand .ink-art,.sign .ink-art", "box-shadow:0 0 0 5px #e4e6e8"],
    [".save .ink-art", "background:#cfc3d3!important;border-radius:4px"],
    [".join .ink-art", "border-radius:50%"],
  ];
  return rules
    .map(([selectors, style]) => {
      const targets = selectors.split(",").map((selector) => prefix + selector);
      return `${targets.join(",")}{${style}}`;
    })
    .join("\n");
}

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
function image(
  name: ImageName | "workshop",
  width: number,
  alt = "",
  display = "block",
) {
  const darkInk = ["logo", "signature", "join", "calendar"].includes(name);
  const surface = name === "calendar" ? "#dfe7d4" : paper;
  return `<img src="cid:wmvp-${name}" width="${width}" alt="${alt}"${darkInk ? ' class="ink-art"' : ""} style="display:${display};width:${width}px;max-width:100%;height:auto;vertical-align:middle;border:0;${darkInk ? backing(surface) : ""}">`;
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
      <td class="topic" style="border-top:1px solid ${rule};padding:14px 8px 14px 0;font:18px/1.22 ${serif};color:${ink}">${item.shortTitle}${when ? `<div class="local" style="margin-top:4px;font:14px/1.4 ${sans};color:#50473b;overflow-wrap:anywhere">${when}</div>` : ""}</td>
      <td class="access" width="54" align="right" style="border-top:1px solid ${rule};white-space:nowrap"><a class="join" href="${item.href}" aria-label="Join ${item.shortTitle} on ${item.date}" style="display:inline-block;padding:14px 0;font:700 14px/1.4 ${sans};color:${ink};text-decoration:underline">Join&nbsp;${image("join", 15, "", "inline-block")}</a></td>
    </tr>`;
    })
    .join("");
  return `<tr><td class="divider" style="border-top:1px solid #ae977c;padding-top:24px">
    <h2 class="headline" style="${heading}">${title}</h2>
    <p class="slot" style="margin:6px 0 14px;font:15px/1.4 ${sans};color:#50473b">${sameSlot ? `${next.weekday}s · ${next.time} · Online` : "Online · Use the join link for each date."}</p>
    ${table}${rows}</table>
  </td></tr>`;
}

function emailFrame(
  status: string,
  preview: string,
  body: string,
  confirmed = false,
) {
  const html = `<!doctype html><html lang="en"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>Weekend MVP · ${escape(status)}</title>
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
  </style>
  <style>
    :root {color-scheme:light dark;supported-color-schemes:light dark}
    @media (prefers-color-scheme: dark) {${darkStyles()}}
  </style>
  <style>${darkStyles("[data-ogsc] ")}</style></head>
  <body class="canvas" style="margin:0;padding:0;background:#ffffff;color:${ink};font:16px/1.4 ${sans}">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escape(preview)}</div>
  <!--[if mso]><table role="presentation" width="600" align="center"><tr><td><![endif]-->
  <table class="sheet" role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" width="100%" bgcolor="${paper}" style="max-width:600px;margin:auto;background:${paper};color:${ink};table-layout:fixed">
  <tr><td class="page" style="padding:0 24px 22px">
    ${table}
    <tr><td class="divider" style="padding:22px 0;border-bottom:1px solid #cbb89d">
      ${table}<tr><td class="brand" width="36%">${image("logo", 190, "Weekend MVP")}</td>
      <td align="right" class="mast" style="font:600 ${confirmed ? 16 : 14}px/1.3 ${sans};color:${ink}">
        ${confirmed ? `<span style="display:inline-block;vertical-align:middle;${backing("#d4dfc6")};border-radius:50%;padding:4px;line-height:1">${image("check", 16)}</span>&nbsp; ` : ""}${escape(status)}
      </td></tr></table>
    </td></tr>
    ${body}
    </table>
  </td></tr></table>
  <!--[if mso]></td></tr></table><![endif]-->
  </body></html>`;

  // Inline MIME parts let Convex send the artwork without a file system or a
  // request to the website. The calendar remains the sole downloadable file.
  const images = (Object.keys(artwork) as ImageName[])
    .filter((name) => html.includes(`src="cid:wmvp-${name}"`))
    .map((name) => ({
      filename: name === "portrait" ? "john.jpg" : name + ".png",
      content_type: name === "portrait" ? "image/jpeg" : "image/png",
      content_id: "wmvp-" + name,
      content: artwork[name],
    }));
  return { html, images };
}

// The delivery adapter has sorted and checked the HTTPS links. Use nested
// presentation tables and inline styles so the email works without the CSS block.
export function confirmationEmail(
  sessions: Session[],
  firstName?: string,
  manage?: string,
) {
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
  // Reschedules keep the original session ID. A series or an older booking
  // without matching art keeps the shared sketch.
  const { sessionId } = sessions[0];
  const illustration =
    !multiple && Object.hasOwn(illustrations, sessionId)
      ? illustrations[sessionId as keyof typeof illustrations]
      : undefined;
  const body = `
    <tr><td style="padding:24px 0">
      ${table}<tr><td width="51%" style="overflow-wrap:anywhere;word-break:break-word">
        <h1 class="hero" style="margin:0;font:700 38px/1.1 ${serif};letter-spacing:-1.8px;color:${ink}">You’re in${name ? `, <em style="color:${accent};font-weight:400">${escape(name)}.</em>` : "."}</h1>
        <p class="intro" style="margin:12px 0 0;font:20px/1.3 ${sans}">${intro}</p>
      </td><td width="49%">${image(illustration ? "workshop" : "sketch", 270)}</td></tr></table>
    </td></tr>
    <tr><td class="feature" bgcolor="#fffaf4" style="background:#fffaf4;border:1px solid #cdb79a;border-radius:14px;padding:20px">
      <p class="eyebrow" style="margin:0 0 16px;${label}">${multiple ? "First" : "Your"} workshop</p>
      ${table}<tr><td class="tile" valign="top" width="23%" style="padding-right:16px">
        <div class="date" style="border:1px solid #ceb699;border-radius:10px;text-align:center">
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
      <div class="save" style="border-radius:10px;background:#dfe7d4;padding:14px">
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
    ${
      manage
        ? `<tr><td style="border-top:1px solid ${rule};padding:18px 0;font:15px/1.5 ${sans}">
      <a class="manage" href="${escape(manage)}" style="font-weight:700;color:${accent}">My workshops →</a><br>
      View your dates, prepare or cancel a seat. Keep this link private.
    </td></tr>`
        : ""
    }
`;
  const frame = emailFrame(
    "Booking confirmed",
    `${intro} ${first.date} · ${first.time}. Your calendar file is attached.`,
    body,
    true,
  );
  if (illustration) {
    frame.images.push({
      filename: "workshop.jpg",
      content_type: "image/jpeg",
      content_id: "wmvp-workshop",
      content: illustration,
    });
  }
  return {
    ...frame,
    seriesSubject: multiple
      ? `You're registered for ${count} free ${what}s`
      : undefined,
  };
}

// Pass only the appropriate, validated destination into the single-date template.
// A withdrawn invitation carries neither a room nor a private schedule link.
type NoticeAccess =
  | { kind: "cancel" | "postponed" }
  | {
      kind: Exclude<NoticeKind, "cancel" | "postponed">;
      url: string;
      manage?: string;
    };

export function noticeEmail(
  session: Session,
  access: NoticeAccess,
  firstName?: string,
) {
  const item = row(session);
  const startTime = clock
    .format(new Date(session.startsAt))
    .replace(/:00\b/, "")
    .replace(/\s+/g, " ");
  const copy = workshopNotice(access.kind, startTime + " UK time", firstName);
  const action = "url" in access ? access : undefined;
  const button =
    access.kind === "replay" ? "Watch the replay" : "Join the workshop";
  const footer = "View your dates or manage a booking. Keep this link private.";
  const title = `<h1 class="hero" style="margin:0;font:700 38px/1.08 ${serif};letter-spacing:-1.4px;color:${ink}">${copy.heading} <em style="font-weight:400;color:${accent}">${copy.emphasis}</em></h1>`;
  const tip = copy.tip
    ? `
    <tr><td style="padding-top:16px">
      <div class="${action ? "save" : "divider"}" style="${action ? "border-radius:10px;background:#dfe7d4;padding:15px" : "border-top:1px solid " + rule + ";padding-top:16px"}">
        ${table}<tr><td width="28" style="padding-right:14px">${image("calendar", 28)}</td>
        <td class="copy" style="padding-left:14px;border-left:1px solid #93a483;font:16px/1.4 ${sans};color:${ink}">
          <strong style="display:block;font:700 20px/1.2 ${serif};margin-bottom:4px">${copy.tip[0]}</strong>${copy.tip[1]}
        </td></tr></table>
      </div>
    </td></tr>`
    : "";
  const body = `
    <tr><td style="padding:20px 0 12px">
      ${action ? `${table}<tr><td width="55%" style="overflow-wrap:anywhere">${title}</td><td width="45%">${image("sketch", 248)}</td></tr></table>` : title}
    </td></tr>
    <tr><td class="intro" style="padding:0 0 18px;font:17px/1.43 ${sans};overflow-wrap:anywhere;color:${ink}">${escape(copy.intro)}</td></tr>
    <tr><td class="feature" bgcolor="#fffaf4" style="background:#fffaf4;border:1px solid #cdb79a;border-radius:14px;padding:19px">
      ${table}<tr><td class="tile" valign="top" width="20%" style="padding-right:18px">
        <div class="date" style="border:1px solid #ceb699;border-radius:10px;text-align:center">
          <div class="month" style="font:700 18px/1.1 ${serif};text-transform:uppercase;background:#f6ead7;border-radius:10px 10px 0 0;padding:7px 0">${item.month}</div>
          <div class="day" style="font:700 46px/1.18 ${serif};padding-bottom:3px">${item.day}</div>
        </div>
      </td><td class="details" valign="top" style="border-left:1px solid ${rule};padding-left:18px">
        <div class="${action ? "eyebrow" : "slot"}" style="${label};font-size:12px;${action ? "" : "color:#5c5144"}">${copy.caption}</div>
        <h2 class="headline" style="${heading};font-size:26px;margin:6px 0 9px;letter-spacing:-.65px">${item.title}</h2>
        <div class="copy" style="font:16px/1.44 ${sans};overflow-wrap:anywhere">${item.date}<br>${item.time}</div>
        ${item.local ? `<div class="local" style="font:15px/1.44 ${sans};overflow-wrap:anywhere;color:#5c5144">${item.local}</div>` : ""}
      </td></tr></table>
      ${
        action
          ? `${table}<tr><td style="padding-top:17px">
        <a class="button" href="${escape(action.url)}" style="display:block;text-align:center;background:${accent};border-radius:30px;padding:13px;font:700 17px/1.3 ${sans};color:#fff;text-decoration:none">${button}&nbsp; ${image("arrow", 18, "", "inline-block")}</a>
      </td></tr></table>`
          : ""
      }
    </td></tr>
    ${tip}
    <tr><td style="padding:22px 0${action?.manage ? "" : " 0"}">
      ${table}<tr><td width="17%" valign="middle">
        <img src="cid:wmvp-portrait" width="88" alt="John Iseghohi" style="display:block;width:100%;max-width:88px;height:auto;border-radius:10px">
      </td><td class="note" valign="middle" style="padding-left:18px">
        <div class="copy" style="font:17px/1.4 ${sans}">${copy.signOff}</div>
        <div class="sign" style="margin-top:4px">${image("signature", 104, "John")}</div>
      </td></tr></table>
    </td></tr>
    ${
      action?.manage
        ? `<tr><td class="divider" style="border-top:1px solid ${rule};padding:15px 0 0;font:14px/1.45 ${sans}">
      <a class="manage" href="${escape(action.manage)}" style="font-weight:700;font-size:16px;color:${accent}">My workshops →</a><br>
      <span class="local" style="color:#5c5144">${footer}</span>
    </td></tr>`
        : ""
    }`;
  const text = [
    copy.intro,
    [copy.caption, session.title, session.times.uk, session.times.local]
      .filter(Boolean)
      .join("\n"),
    action && button + "\n" + action.url,
    copy.tip?.join("\n"),
    copy.signOff + "\nJohn Iseghohi\nWeekend MVP",
    action?.manage &&
      "My workshops (private link)\n" + action.manage + "\n" + footer,
  ]
    .filter(Boolean)
    .join("\n\n");
  return {
    ...emailFrame(copy.label, copy.preview, body),
    subject: copy.subject + " | " + session.title,
    text,
  };
}

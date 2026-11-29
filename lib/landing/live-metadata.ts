import { timeLabel } from "./live-hub-schedule";

const searchDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

export function liveSearchStart(startAt: number) {
  return `${searchDate.format(startAt).replace(",", "")}, ${timeLabel(startAt)} GMT`;
}

export function resolveLiveSearchText(
  template: string,
  values: Readonly<Record<string, number | string>>,
  field: string,
) {
  const expected = Object.keys(values).map((name) => `{${name}}`).sort();
  const actual = (template.match(/\{[^{}]*\}/g) ?? []).sort();
  if (expected.length !== actual.length || expected.some((token, index) => token !== actual[index])) {
    throw new Error(`${field} requires exactly one of each token: ${expected.join(", ")}`);
  }
  const text = template.replace(/\{([^{}]*)\}/g, (_, name: string) => String(values[name]));
  if (/[{}]/.test(text)) throw new Error(`${field} contains an incomplete token`);
  return text;
}

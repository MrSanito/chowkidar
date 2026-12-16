export const APP_TIMEZONE = "Asia/Kolkata";

const DAY_LABELS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
// Display order starting Mon..Sun (matches Settings screenshot)
export const WEEK_DAYS_MON_FIRST = [
  { index: 1, label: "Mon" },
  { index: 2, label: "Tue" },
  { index: 3, label: "Wed" },
  { index: 4, label: "Thu" },
  { index: 5, label: "Fri" },
  { index: 6, label: "Sat" },
  { index: 0, label: "Sun" },
] as const;

export function getDayShortLabel(dayIndex: number): string {
  return DAY_LABELS_SHORT[dayIndex] ?? "";
}

/** Returns YYYY-MM-DD in Asia/Kolkata */
export function getKolkataDateKey(input: Date | string = new Date()): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

/** Returns YYYY-MM-DD for a Postgres `@db.Date` value without shifting timezone */
export function getDbDateKey(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toISOString().slice(0, 10);
}

/** Returns 0 (Sun) .. 6 (Sat) for a YYYY-MM-DD date key */
export function getDayIndexFromKey(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1)).getUTCDay();
}

/** Returns "Wednesday, 16 Dec" */
export function formatLongDate(input: Date | string = new Date()): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const weekday = new Intl.DateTimeFormat("en-IN", {
    timeZone: APP_TIMEZONE,
    weekday: "long",
  }).format(date);
  const day = new Intl.DateTimeFormat("en-IN", {
    timeZone: APP_TIMEZONE,
    day: "numeric",
  }).format(date);
  const month = new Intl.DateTimeFormat("en-IN", {
    timeZone: APP_TIMEZONE,
    month: "short",
  }).format(date);
  return `${weekday}, ${day} ${month}`;
}

/** Returns "Wed, 16 Dec" */
export function formatShortDate(dateKeyOrDate: Date | string): string {
  const isKey = typeof dateKeyOrDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateKeyOrDate);
  const date = isKey
    ? new Date(`${dateKeyOrDate}T00:00:00+05:30`)
    : typeof dateKeyOrDate === "string"
      ? new Date(dateKeyOrDate)
      : dateKeyOrDate;
  const weekday = new Intl.DateTimeFormat("en-IN", {
    timeZone: APP_TIMEZONE,
    weekday: "short",
  }).format(date);
  const day = new Intl.DateTimeFormat("en-IN", {
    timeZone: APP_TIMEZONE,
    day: "numeric",
  }).format(date);
  const month = new Intl.DateTimeFormat("en-IN", {
    timeZone: APP_TIMEZONE,
    month: "short",
  }).format(date);
  return `${weekday}, ${day} ${month}`;
}

/** Returns "Aaj, 16 Dec", "Kal, 15 Dec", or "Mon, 14 Dec" */
export function formatRelativeDayHeading(dateKey: string): string {
  const todayKey = getKolkataDateKey(new Date());
  const yestDate = new Date(`${todayKey}T00:00:00Z`);
  yestDate.setUTCDate(yestDate.getUTCDate() - 1);
  const yesterdayKey = yestDate.toISOString().slice(0, 10);

  const date = new Date(`${dateKey}T00:00:00+05:30`);
  const day = new Intl.DateTimeFormat("en-IN", {
    timeZone: APP_TIMEZONE,
    day: "numeric",
  }).format(date);
  const month = new Intl.DateTimeFormat("en-IN", {
    timeZone: APP_TIMEZONE,
    month: "short",
  }).format(date);

  if (dateKey === todayKey) return `Aaj, ${day} ${month}`;
  if (dateKey === yesterdayKey) return `Kal, ${day} ${month}`;
  return formatShortDate(dateKey);
}

/** Returns "11:20 AM" in Asia/Kolkata */
export function formatTimeKolkata(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIMEZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

/** Converts "19:00" to "7:00 PM" */
export function formatClock24To12(time24: string): string {
  const [hStr, mStr] = time24.split(":");
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

/** Builds a caption from template like "{client} ke liye photos, {date}" */
export function renderCaptionTemplate(
  template: string,
  clientName: string,
  dateInput: Date | string = new Date()
): string {
  const safeClient = clientName || "Client";
  return template
    .replaceAll("{client}", safeClient)
    .replaceAll("{date}", formatShortDate(getKolkataDateKey(dateInput)));
}

/** Generates YYYY-MM-DD keys going backwards `count` days from today in Asia/Kolkata */
export function getLastNDaysKeys(count: number): string[] {
  const todayKey = getKolkataDateKey(new Date());
  const keys: string[] = [];
  const cursor = new Date(`${todayKey}T00:00:00Z`);
  for (let i = 0; i < count; i++) {
    keys.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return keys;
}

export function getInitial(name: string): string {
  return (name.trim().charAt(0) || "R").toUpperCase();
}

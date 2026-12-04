const KST = "Asia/Seoul";

const dayParts = new Intl.DateTimeFormat("ko-KR", {
  timeZone: KST,
  month: "numeric",
  day: "numeric",
  weekday: "short",
});
const timeParts = new Intl.DateTimeFormat("ko-KR", {
  timeZone: KST,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function pick(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((p) => p.type === type)?.value ?? "";
}

/** 날짜와 요일을 "12. 9.(수)"로. 한국 시간 기준이다. */
export function dayLabel(iso: string): string {
  const parts = dayParts.formatToParts(new Date(iso));
  return `${pick(parts, "month")}. ${pick(parts, "day")}.(${pick(parts, "weekday")})`;
}

/** 시각을 "13:30"으로. 한국 시간 기준이다. */
export function timeLabel(iso: string): string {
  const parts = timeParts.formatToParts(new Date(iso));
  return `${pick(parts, "hour")}:${pick(parts, "minute")}`;
}

/** "2026-12-02"를 "2026.12.02"로. 학교 게시판의 표기와 같다. */
export function dotDate(date: string): string {
  return date.replaceAll("-", ".");
}

/**
 * 운영 기간을 한 줄로. 하루 안에 끝나면 "12. 9.(수) 13:30~15:30",
 * 여러 날이면 "9. 7.(월)~12. 11.(금)".
 */
export function periodLabel(start: string | null, end: string | null): string | null {
  if (!start) return null;
  if (!end) return `${dayLabel(start)} ${timeLabel(start)}`;
  return dayLabel(start) === dayLabel(end)
    ? `${dayLabel(start)} ${timeLabel(start)}~${timeLabel(end)}`
    : `${dayLabel(start)}~${dayLabel(end)}`;
}

/** 시작 시점을 한 줄로. 하루짜리면 "12. 9.(수) 13:30", 여러 날이면 "9. 7.(월)~12. 11.(금)". */
export function startLabel(start: string | null, end: string | null): string | null {
  if (!start) return null;
  return end && dayLabel(start) !== dayLabel(end)
    ? `${dayLabel(start)}~${dayLabel(end)}`
    : `${dayLabel(start)} ${timeLabel(start)}`;
}

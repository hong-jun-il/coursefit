const KST = "Asia/Seoul";

const dayParts = new Intl.DateTimeFormat("ko-KR", {
  timeZone: KST,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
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

/** 날짜와 요일을 "2026.12.09(수)"로. 한국 시간 기준이다. */
export function dayLabel(iso: string): string {
  const parts = dayParts.formatToParts(new Date(iso));
  return `${pick(parts, "year")}.${pick(parts, "month")}.${pick(parts, "day")}(${pick(parts, "weekday")})`;
}

/** 시각을 "13:30"으로. 한국 시간 기준이다. */
export function timeLabel(iso: string): string {
  const parts = timeParts.formatToParts(new Date(iso));
  return `${pick(parts, "hour")}:${pick(parts, "minute")}`;
}

/** 날짜와 시각을 "2026.12.12 09:24"로. 한국 시간 기준이다 (커뮤니티 글 상세). */
export function dateTimeLabel(iso: string): string {
  const date = new Date(iso);
  const day = dayParts.formatToParts(date);
  return `${pick(day, "year")}.${pick(day, "month")}.${pick(day, "day")} ${timeLabel(iso)}`;
}

/** 날짜를 "2026.12.12"로. 한국 시간 기준이다. */
export function dateLabel(iso: string): string {
  return dateTimeLabel(iso).slice(0, 10);
}

/** 오늘이면 "오늘", 어제면 "어제", 그 전이면 "2026.12.12". 한국 시간 기준이다. */
export function dayWord(iso: string): string {
  const day = dateLabel(iso);
  const now = Date.now();
  if (day === dateLabel(new Date(now).toISOString())) return "오늘";
  if (day === dateLabel(new Date(now - 24 * 60 * 60_000).toISOString())) return "어제";
  return day;
}

/** "2026-12-02"를 "2026.12.02"로. 학교 게시판의 표기와 같다. */
export function dotDate(date: string): string {
  return date.replaceAll("-", ".");
}

/**
 * 운영 기간을 한 줄로. 하루 안에 끝나면 "2026.12.09(수) 13:30~15:30",
 * 여러 날이면 "2026.09.07(월)~2026.12.11(금)".
 */
export function periodLabel(start: string | null, end: string | null): string | null {
  if (!start) return null;
  if (!end) return `${dayLabel(start)} ${timeLabel(start)}`;
  return dayLabel(start) === dayLabel(end)
    ? `${dayLabel(start)} ${timeLabel(start)}~${timeLabel(end)}`
    : `${dayLabel(start)}~${dayLabel(end)}`;
}

/** 시작 시점을 한 줄로. 하루짜리면 "2026.12.09(수) 13:30", 여러 날이면 "2026.09.07(월)~2026.12.11(금)". */
export function startLabel(start: string | null, end: string | null): string | null {
  if (!start) return null;
  return end && dayLabel(start) !== dayLabel(end)
    ? `${dayLabel(start)}~${dayLabel(end)}`
    : `${dayLabel(start)} ${timeLabel(start)}`;
}

/** 지난 시간을 "3시간 전", "어제", "2주 전"으로. */
export function agoLabel(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (minutes < 1) return "방금 전";
  if (hours < 1) return `${minutes}분 전`;
  if (days < 1) return `${hours}시간 전`;
  if (days === 1) return "어제";
  if (days < 7) return `${days}일 전`;
  if (days < 30) return `${Math.floor(days / 7)}주 전`;
  if (days < 365) return `${Math.floor(days / 30)}달 전`;
  return `${Math.floor(days / 365)}년 전`;
}

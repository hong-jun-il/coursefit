import type { ReactNode } from "react";
import type { RankChange, SeniorCard } from "@/types/seniors";
import { cn } from "@/utils/cn";
import { shortUnitName } from "@/utils/korean";

/** "모바일소프트웨어 × 빅데이터" */
export function comboOf(tracks: string[]): string {
  return tracks.map(shortUnitName).join(" × ");
}

/** 카드의 큰 줄: 진로를 공개했으면 "모아페이 · 앱 개발자", 아니면 조합. */
export function headline(card: Pick<SeniorCard, "lines" | "tracks">): string {
  return card.lines.length > 0 ? card.lines.join(" · ") : comboOf(card.tracks);
}

const BADGE_BASE = "flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold";

export function Badge({
  tone,
  children,
}: {
  tone: "success" | "primary" | "muted";
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        BADGE_BASE,
        tone === "success" && "bg-success-soft text-success-deep",
        tone === "primary" && "bg-primary-soft text-primary-strong",
        tone === "muted" && "bg-surface-2 text-muted",
      )}
    >
      {children}
    </span>
  );
}

/** 진로 배지 (취업, 대학원, 기타)와 "기업 공개". */
export function CareerBadges({ card }: { card: Pick<SeniorCard, "badge" | "company_shown"> }) {
  return (
    <>
      {card.badge && <Badge tone={card.badge === "기타" ? "muted" : "success"}>{card.badge}</Badge>}
      {card.company_shown && <Badge tone="primary">기업 공개</Badge>}
    </>
  );
}

/** 랭킹의 변동: ▲2, ▼1, –, NEW */
export function changeText(change: RankChange): { text: string; className: string } {
  if (change.kind === "new") return { text: "NEW", className: "text-success" };
  if (change.kind === "up") return { text: `▲${change.by}`, className: "text-danger" };
  if (change.kind === "down") return { text: `▼${change.by}`, className: "text-muted" };
  return { text: "–", className: "text-muted" };
}

/** 랭킹 변동을 화면 낭독기가 읽을 말 */
export function changeLabel(change: RankChange): string {
  if (change.kind === "new") return "새로 올라옴";
  if (change.kind === "up") return `지난주보다 ${change.by}계단 올라감`;
  if (change.kind === "down") return `지난주보다 ${change.by}계단 내려감`;
  return "지난주와 같음";
}

export function BookmarkIcon({ filled, className }: { filled: boolean; className?: string }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z" />
    </svg>
  );
}

export function HeartIcon({ filled, className }: { filled: boolean; className?: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
    </svg>
  );
}

/** "12. 2." 처럼 저장한 날 */
export function shortDate(iso: string): string {
  const [, month, day] = iso.split("-").map(Number);
  return `${month}. ${day}.`;
}

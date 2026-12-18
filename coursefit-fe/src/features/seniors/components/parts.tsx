import Link from "next/link";
import type { ReactNode } from "react";
import type { SeniorCard } from "@/types/seniors";
import { cn } from "@/utils/cn";
import { shortUnitName } from "@/utils/korean";

/** "모바일소프트웨어 × 빅데이터" */
export function comboOf(tracks: string[]): string {
  return tracks.map(shortUnitName).join(" × ");
}

/** 학기 이름 옆의 작은 파란 표시 (예: 담을 거리 3). */
export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="bg-primary-soft text-primary-strong flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold">
      {children}
    </span>
  );
}

type Head = Pick<SeniorCard, "cohort" | "result" | "job" | "place">;

/** 카드 제목과 그 아래 한 줄 (시안 4b): "앱 개발자" / "모아페이 · 21학번", "3학년 2학기" / "재학 중 · 24학번". */
export function headOf(card: Head): { title: string; who: string } {
  const title = card.job ?? card.result ?? card.cohort;
  // 있는 곳을 모르면 결과를 대신 쓴다. "기타"는 하는 일이 곧 결과라 쓰지 않는다
  const where = card.place ?? (card.result === "기타" ? null : card.result);
  const who = [where, card.cohort].filter((part) => part && part !== title).join(" · ");
  return { title, who };
}

/** 카드의 추천 한 줄: "고급모바일프로그래밍 외 1" */
export function picksLine(picks: string[]): string {
  return picks.length > 1 ? `${picks[0]} 외 ${picks.length - 1}` : (picks[0] ?? "");
}

/** 카드 아래쪽의 이름 붙은 한 줄: 트랙, 추천. */
export function CardLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-2.5 text-[13.5px] leading-[1.45]">
      <dt className="text-muted w-[26px] flex-none">{label}</dt>
      <dd className="min-w-0 flex-1 font-semibold break-keep">{children}</dd>
    </div>
  );
}

const cardTitle = "text-[19px] leading-[1.3] font-extrabold tracking-[-0.03em] break-keep";

/**
 * 선배 카드 (시안 4b 랭킹, 4e 저장함, 4f 미리보기): 하는 일, 누구인지, 한마디 말풍선, 트랙과 추천.
 * href가 있으면 카드 어디를 눌러도 상세가 열린다. aside의 버튼은 relative z-[1]이어야 눌린다.
 */
export function SeniorCardView({
  card,
  href,
  rank,
  aside,
  note,
  footer,
}: {
  card: Head & Pick<SeniorCard, "word" | "picks" | "tracks">;
  href?: string;
  /** 랭킹의 순위. 순위를 매길 수 없으면 없다 */
  rank?: number;
  /** 오른쪽 위: 저장 버튼, 링크 아이콘 */
  aside?: ReactNode;
  /** 트랙 이름 뒤의 작은 표시: 내 트랙 조합, 내 로드맵 */
  note?: string;
  /** 맨 아래 줄: 담을 거리, 저장한 날, 공개한 날 */
  footer?: ReactNode;
}) {
  const { title, who } = headOf(card);
  return (
    <div className="relative flex h-full flex-col rounded-[22px] bg-white px-[18px] pt-[18px] pb-[17px] transition-[opacity,box-shadow] duration-200 has-[a:active]:opacity-70 lg:has-[a:hover]:shadow-[0_8px_24px_rgba(3,46,110,0.08)]">
      <div className="flex items-start gap-2.5">
        {rank !== undefined && (
          <span className="text-primary min-w-4 flex-none text-[19px] leading-[1.3] font-extrabold tabular-nums">
            {rank}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {href ? (
            <Link
              href={href}
              className={cn(cardTitle, "after:absolute after:inset-0 after:rounded-[22px]")}
            >
              {title}
            </Link>
          ) : (
            <span className={cardTitle}>{title}</span>
          )}
          {who && <span className="text-muted text-[13.5px]">{who}</span>}
        </span>
        {aside}
      </div>
      {card.word && (
        <p className="bg-bubble text-bubble-ink mt-[13px] rounded-[4px_16px_16px_16px] px-4 py-[13px] text-[15.5px] leading-normal font-bold tracking-[-0.015em] text-pretty break-keep">
          {card.word}
        </p>
      )}
      <dl className="mt-3.5 flex flex-col gap-[5px]">
        <CardLine label="트랙">
          {comboOf(card.tracks)}
          {note && (
            <span className="text-primary-strong pl-1.5 text-[12.5px] font-bold whitespace-nowrap">
              {note}
            </span>
          )}
        </CardLine>
        {card.picks.length > 0 && <CardLine label="추천">{picksLine(card.picks)}</CardLine>}
      </dl>
      {footer && (
        <div className="border-surface-2 text-muted mt-auto border-t pt-3 text-[13px] [&:not(:first-child)]:mt-3.5">
          {footer}
        </div>
      )}
    </div>
  );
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

import { Fold, LaneBox, laneRow, type Lane } from "@/components/ui/Fold";
import type { RoadmapItem, RoadmapTerm } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { RecordTag } from "./parts";
import { MajorBadge } from "./MajorBadge";
import { RetakeBadge } from "./RetakeBadge";

const ORDER: Lane[] = ["교과", "비교과", "자격증", "교외"];

/** 항목의 종류. 학점이 있으면 교과, 아니면 비교과·자격증·교외 중 하나다. */
function laneOf(item: RoadmapItem): Lane {
  if (item.credits !== null) return "교과";
  return item.tag === "비교과" || item.tag === "자격증" ? item.tag : "교외";
}

/** 학기에 담긴 것을 종류별 상자로 나눈다. 빈 상자는 뺀다. */
function lanes(items: RoadmapItem[]): { lane: Lane; items: RoadmapItem[] }[] {
  return ORDER.map((lane) => ({
    lane,
    items: items.filter((item) => laneOf(item) === lane),
  })).filter((group) => group.items.length > 0);
}

function laneCount(lane: Lane, items: RoadmapItem[]): string {
  if (lane !== "교과") return `${items.length}개`;
  const total = items.reduce((sum, item) => sum + (item.credits ?? 0), 0);
  return `${items.length}과목 · ${credits(total)}학점`;
}

/** 학기 이름 옆의 한 줄: 학점. 접힌 학기는 상태까지 함께 적는다. 지난 학기의 평점은 따로 굵게 보여준다. */
function meta(term: RoadmapTerm, open: boolean): string {
  const total = `${credits(term.credits)}학점`;
  if (term.state === "done") return total;
  if (term.state === "current") return open ? total : `수강 중 · ${total}`;
  return open ? `${total} 담음` : `계획 · ${total} 담음`;
}

const BADGE = {
  current: { text: "수강 중", className: "bg-progress-soft text-progress-deep" },
  planned: { text: "계획", className: "bg-primary-soft text-primary-strong" },
} as const;

/** 상자 안의 한 줄: 이름과 오른쪽의 짧은 설명. 과목은 구분과 학점, 지난 학기는 성적까지 보여준다. */
function ItemLine({ item, past }: { item: RoadmapItem; past: boolean }) {
  const course = item.credits !== null;
  return (
    <>
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="min-w-0 text-[14.5px] font-semibold">{item.name}</span>
        <MajorBadge major={item.major} />
      </span>
      {item.retake && <RetakeBadge />}
      <span className="text-muted flex-none text-[12.5px]">
        {course
          ? item.retake
            ? item.tag
            : `${item.tag} · ${credits(item.credits ?? 0)}학점`
          : item.points
            ? `${item.points}P`
            : ""}
      </span>
      {past && course && item.grade && (
        <span className="min-w-7 flex-none text-right text-sm font-bold">{item.grade}</span>
      )}
    </>
  );
}

/**
 * 3a-2 · 3a-2b 내 로드맵의 학기 한 줄. 누르면 접히거나 펼쳐지고, 펼치면 담긴 것이 종류별 상자로 나온다.
 * 담긴 줄을 누르면 그 학기의 상세가 열린다. 이번 학기와 남은 학기에는 "+ 담기"가, 지난 학기에는 상세를 여는 "수정"이 있다.
 */
export function TermFold({
  term,
  open,
  onToggle,
  onAdd,
  onDetail,
  fresh = false,
  onDelete,
}: {
  term: RoadmapTerm;
  open: boolean;
  onToggle: () => void;
  /** 담기 시트를 연다 */
  onAdd: () => void;
  /** 학기 상세를 연다 (담은 것을 빼고, 지난 활동을 적는 곳) */
  onDetail: () => void;
  /** 방금 추가한 학기다. 눈에 띄게 파란 테두리를 두른다 */
  fresh?: boolean;
  /** 추가한 학기를 지울지 묻는다. 지울 수 있는 학기(term.deletable)에만 버튼이 나온다 */
  onDelete?: () => void;
}) {
  const past = term.state === "done";
  const name = `${term.year}학년 ${term.term}학기`;
  const groups = lanes(term.items);

  return (
    <Fold
      label={name}
      open={open}
      onToggle={onToggle}
      openClassName={
        fresh
          ? "border-primary border-[1.5px] bg-white"
          : past
            ? "border-primary-line border-[1.5px] bg-white"
            : undefined
      }
      title={
        <>
          {/* 펼치면 이름 옆에 상태와 학점을 붙여 쓰고, 접으면 오른쪽 끝에 적는다 */}
          <span className={cn("text-[15px] font-bold", !open && "flex-1")}>{name}</span>
          {open && term.state !== "done" && (
            <span
              className={cn(
                "flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold",
                BADGE[term.state].className,
              )}
            >
              {BADGE[term.state].text}
            </span>
          )}
          <span
            className={cn("flex flex-none items-baseline tabular-nums", open ? "gap-1.5" : "gap-2")}
          >
            <span className="text-muted text-[13px]">{meta(term, open)}</span>
            {past && term.gpa !== null && (
              <span className="text-sm font-bold">
                <span className="sr-only">평점 </span>
                {term.gpa.toFixed(2)}
              </span>
            )}
          </span>
        </>
      }
      actions={
        open && (
          <button
            type="button"
            onClick={past ? onDetail : onAdd}
            aria-label={past ? `${name} 수정` : `${name}에 담기`}
            className={cn(
              "bg-primary-soft text-primary-strong flex h-8 flex-none items-center rounded-[10px] text-[13.5px] font-bold transition-[scale] duration-200 active:scale-[0.96]",
              past ? "gap-1 px-2.5" : "px-3",
            )}
          >
            {past ? (
              <>
                <PencilIcon />
                수정
              </>
            ) : (
              "+ 담기"
            )}
          </button>
        )
      }
    >
      {groups.length === 0 &&
        (past ? (
          <p className="text-muted px-1.5 pb-1.5 text-[13px]">아직 담은 것이 없어요.</p>
        ) : (
          <p className="bg-surface text-muted flex min-h-[72px] items-center justify-center rounded-xl px-4 py-3 text-center text-[13.5px]">
            아직 담은 게 없어요
          </p>
        ))}
      {groups.map((group) => (
        <LaneBox
          key={group.lane}
          lane={group.lane}
          count={laneCount(group.lane, group.items)}
          aside={past && group.lane === "교과" && <RecordTag />}
        >
          {group.items.map((item, i) => (
            <li key={`${item.kind}-${item.name}-${i}`}>
              <button
                type="button"
                onClick={onDetail}
                className={cn(laneRow, "transition-opacity duration-150 active:opacity-60")}
              >
                <ItemLine item={item} past={past} />
              </button>
            </li>
          ))}
        </LaneBox>
      ))}
      {term.deletable && onDelete && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onDelete}
            aria-label={`${name} 삭제`}
            aria-haspopup="dialog"
            className="text-danger flex min-h-9 items-center px-1.5 text-[13px] font-bold transition-opacity duration-150 active:opacity-60"
          >
            학기 삭제
          </button>
        </div>
      )}
    </Fold>
  );
}

function PencilIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  );
}

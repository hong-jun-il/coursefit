import { Fold, LaneBox, laneRow, type Lane } from "@/components/ui/Fold";
import type { RoadmapItem, RoadmapTerm } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { MdBadge, RecordTag, termName } from "./parts";
import { MajorBadge } from "./MajorBadge";
import { RetakeBadge } from "./RetakeBadge";

const ORDER: Lane[] = ["학점인정", "교과", "비교과", "자격증", "교외"];

/** 항목의 종류. 학점 인정이 아니고 학점이 있으면 교과, 아니면 비교과·자격증·교외 중 하나다. */
function laneOf(item: RoadmapItem): Lane {
  if (item.lane === "학점인정") return "학점인정";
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

function laneCount(lane: Lane, all: RoadmapItem[]): string {
  const items = all.filter((item) => !item.missed); // 못 들은 과목은 세지 않는다
  const total = items.reduce((sum, item) => sum + (item.credits ?? 0), 0);
  if (lane === "학점인정") return `${items.length}개 · ${credits(total)}학점`;
  if (lane !== "교과") return `${items.length}개`;
  return `${items.length}과목 · ${credits(total)}학점`;
}

/** 학기 이름 옆의 한 줄: 학점. 접힌 학기는 상태까지 함께 적는다. 지난 학기의 평점은 따로 굵게 보여준다. */
function meta(term: RoadmapTerm, open: boolean): string {
  const total = `${credits(term.credits)}학점`;
  if (term.state === "done") return total;
  if (term.state === "current") return open ? total : `수강 중 · ${total}`;
  if (term.credits === 0) return open ? "" : "계획";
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
        {item.md && <MdBadge />}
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

/** 3a-2c 담았지만 그 학기에 듣지 못한 과목. 앞으로의 학기에 다시 담을 수 있고, 담고 나면 담은 학기를 적는다. */
function MissedRow({ item, onRetry }: { item: RoadmapItem; onRetry: () => void }) {
  return (
    <div className="border-line-dash flex min-h-11 items-center gap-2 rounded-[10px] border border-dashed pr-1.5 pl-[11px]">
      <span className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5">
        <span className="text-muted min-w-0 text-[14.5px] font-semibold">{item.name}</span>
        <span className="text-danger flex-none text-[12.5px] font-bold">못 들음</span>
      </span>
      {item.again && (
        <span className="text-muted flex-none pr-1.5 text-[12.5px] font-semibold">
          {termName(item.again)}에 담음
        </span>
      )}
      {item.retry && (
        <button
          type="button"
          aria-label={`${item.name} 다시 담기`}
          aria-haspopup="dialog"
          onClick={onRetry}
          className="bg-primary-soft text-primary-strong press relative flex h-8 flex-none items-center rounded-[9px] px-[11px] text-[13px] font-bold after:absolute after:-inset-x-1 after:-inset-y-1.5"
        >
          다시 담기
        </button>
      )}
    </div>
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
  onRetry,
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
  /** 못 들은 과목을 다시 담을 학기를 고르는 시트를 연다 */
  onRetry: (item: RoadmapItem) => void;
  /** 방금 추가한 학기다. 눈에 띄게 파란 테두리를 두른다 */
  fresh?: boolean;
  /** 추가한 학기를 지울지 묻는다. 지울 수 있는 학기(term.deletable)에만 버튼이 나온다 */
  onDelete?: () => void;
}) {
  const past = term.state === "done";
  const name = termName(term);
  const groups = lanes(term.items);
  const badge = term.state !== "done" ? BADGE[term.state] : null;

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
          {open && badge && (
            <span
              className={cn(
                "flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold",
                badge.className,
              )}
            >
              {badge.text}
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
              "bg-primary-soft text-primary-strong press flex h-8 flex-none items-center rounded-[10px] text-[13.5px] font-bold",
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
              {item.missed ? (
                <MissedRow item={item} onRetry={() => onRetry(item)} />
              ) : (
                <button
                  type="button"
                  onClick={onDetail}
                  className={cn(laneRow, "transition-opacity duration-150 active:opacity-60")}
                >
                  <ItemLine item={item} past={past} />
                </button>
              )}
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

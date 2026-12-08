import { Fold, LaneBox, laneRow, type Lane } from "@/components/ui/Fold";
import type { RoadmapItem, RoadmapTerm } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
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

/** 학기 이름 옆의 한 줄: 지난 학기는 학점과 평점, 접힌 학기는 상태까지 함께 적는다. */
function meta(term: RoadmapTerm, open: boolean): string {
  const total = `${credits(term.credits)}학점`;
  if (term.state === "done") return term.gpa !== null ? `${total} · ${term.gpa.toFixed(2)}` : total;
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
      <span className="min-w-0 flex-1 text-[14.5px] font-semibold">{item.name}</span>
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
        // A 학점은 눈에 띄게 한다
        <span
          className={cn(
            "min-w-[22px] flex-none text-right text-[13px] font-extrabold",
            item.grade.startsWith("A") && "text-primary-strong",
          )}
        >
          {item.grade}
        </span>
      )}
    </>
  );
}

/**
 * 3c-1 내 로드맵의 학기 한 줄. 누르면 접히거나 펼쳐지고, 펼치면 담긴 것이 종류별 상자로 나온다.
 * 이번 학기와 남은 학기에는 "+ 담기"가 있고, 담긴 줄을 누르면 그 학기의 상세가 열린다.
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
  /** 학기 상세를 연다 (담은 것을 빼는 곳) */
  onDetail: () => void;
  /** 방금 추가한 학기다. 눈에 띄게 파란 테두리를 두른다 */
  fresh?: boolean;
  /** 추가한 학기를 지울지 묻는다. 지울 수 있는 학기(term.deletable)에만 버튼이 나온다 */
  onDelete?: () => void;
}) {
  const past = term.state === "done";
  const name = `${term.year}학년 ${term.term}학기`;
  const groups = lanes(term.items);
  // 펼친 이번 학기와 남은 학기는 이름 옆에 상태와 학점을 붙여 쓰고, 그 밖에는 오른쪽 끝에 적는다
  const inline = open && !past;

  return (
    <Fold
      label={name}
      open={open}
      onToggle={onToggle}
      openClassName={fresh ? "border-primary bg-white" : undefined}
      title={
        <>
          <span className={cn("text-[15px] font-bold", !inline && "flex-1")}>{name}</span>
          {inline && term.state !== "done" && (
            <span
              className={cn(
                "flex-none rounded-md px-1.5 py-0.5 text-[11.5px] font-bold",
                BADGE[term.state].className,
              )}
            >
              {BADGE[term.state].text}
            </span>
          )}
          <span className="text-muted flex-none text-[13px] tabular-nums">{meta(term, open)}</span>
        </>
      }
      actions={
        inline && (
          <button
            type="button"
            onClick={onAdd}
            aria-label={`${name}에 담기`}
            className="bg-primary-soft text-primary-strong flex h-8 flex-none items-center rounded-[10px] px-3 text-[13.5px] font-bold transition-[scale] duration-200 active:scale-[0.96]"
          >
            + 담기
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
        <LaneBox key={group.lane} lane={group.lane} count={laneCount(group.lane, group.items)}>
          {group.items.map((item, i) => (
            <li key={`${item.kind}-${item.name}-${i}`}>
              {past ? (
                <div className={laneRow}>
                  <ItemLine item={item} past />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onDetail}
                  className={cn(laneRow, "transition-opacity duration-150 active:opacity-60")}
                >
                  <ItemLine item={item} past={false} />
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

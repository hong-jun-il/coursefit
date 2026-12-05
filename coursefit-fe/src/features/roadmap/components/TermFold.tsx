import type { RoadmapItem, RoadmapTerm } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { credits } from "@/utils/format";
import { RetakeBadge } from "./RetakeBadge";

type Lane = {
  id: string;
  label: string;
  dot: string;
  text: string;
  items: RoadmapItem[];
};

/** 학기에 담긴 것을 교과, 비교과, 자격증, 교외 활동 상자로 나눈다. 빈 상자는 뺀다. */
function lanes(items: RoadmapItem[]): Lane[] {
  const named = (tag: string) => items.filter((item) => item.credits === null && item.tag === tag);
  return [
    {
      id: "course",
      label: "교과",
      dot: "bg-primary-strong",
      text: "text-primary-strong",
      items: items.filter((item) => item.credits !== null),
    },
    {
      id: "program",
      label: "비교과",
      dot: "bg-lane-program",
      text: "text-lane-program",
      items: named("비교과"),
    },
    {
      id: "certificate",
      label: "자격증",
      dot: "bg-success-deep",
      text: "text-success-deep",
      items: named("자격증"),
    },
    {
      id: "outside",
      label: "교외 활동",
      dot: "bg-lane-outside",
      text: "text-lane-outside",
      items: named("교외"),
    },
  ].filter((lane) => lane.items.length > 0);
}

function laneCount(lane: Lane): string {
  if (lane.id !== "course") return `${lane.items.length}개`;
  const total = lane.items.reduce((sum, item) => sum + (item.credits ?? 0), 0);
  return `${lane.items.length}과목 · ${credits(total)}학점`;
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

const ROW = "flex min-h-11 w-full items-center gap-2 rounded-[10px] bg-white px-3 py-2 text-left";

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
}: {
  term: RoadmapTerm;
  open: boolean;
  onToggle: () => void;
  /** 담기 시트를 연다 */
  onAdd: () => void;
  /** 학기 상세를 연다 (담은 것을 빼는 곳) */
  onDetail: () => void;
}) {
  const past = term.state === "done";
  const name = `${term.year}학년 ${term.term}학기`;
  const bodyId = `term-${term.year}-${term.term}`;
  const groups = lanes(term.items);
  // 펼친 이번 학기와 남은 학기는 이름 옆에 상태와 학점을 붙여 쓰고, 그 밖에는 오른쪽 끝에 적는다
  const inline = open && !past;

  return (
    <section
      aria-label={name}
      className={cn(
        "rounded-[14px] border transition-colors duration-200",
        open ? "border-line bg-white" : "border-surface bg-surface",
      )}
    >
      <div className="flex min-h-[54px] items-center gap-2 px-[15px]">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={bodyId}
          className="flex min-h-[54px] min-w-0 flex-1 items-center gap-2 text-left"
        >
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
        </button>
        {inline && (
          <button
            type="button"
            onClick={onAdd}
            aria-label={`${name}에 담기`}
            className="bg-primary-soft text-primary-strong flex h-8 flex-none items-center rounded-[10px] px-3 text-[13.5px] font-bold transition-[scale] duration-200 active:scale-[0.96]"
          >
            + 담기
          </button>
        )}
        {/* 화살표도 눌러서 접고 펼 수 있다. 같은 동작의 버튼이 앞에 있어 낭독기에는 숨긴다 */}
        <button
          type="button"
          onClick={onToggle}
          tabIndex={-1}
          aria-hidden="true"
          className="flex h-[54px] flex-none items-center"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={cn(
              "text-muted transition-transform duration-200 motion-reduce:transition-none",
              open && "rotate-180",
            )}
          >
            <path d="M5 7.5l5 5 5-5" />
          </svg>
        </button>
      </div>
      <div
        id={bodyId}
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div inert={!open} className="overflow-hidden">
          <div className="flex flex-col gap-2 px-[9px] pt-0.5 pb-[9px]">
            {groups.length === 0 && (
              <p className="text-muted px-1.5 pb-1.5 text-[13px]">아직 담은 것이 없어요.</p>
            )}
            {groups.map((lane) => (
              <div
                key={lane.id}
                className="bg-surface flex flex-col gap-1.5 rounded-xl px-2 pt-1 pb-2"
              >
                <h3 className="flex min-h-[34px] items-center gap-2 px-1.5">
                  <span
                    aria-hidden="true"
                    className={cn("size-2 flex-none rounded-full", lane.dot)}
                  />
                  <span className={cn("text-[13.5px] font-bold", lane.text)}>{lane.label}</span>
                  <span className="text-muted text-[12.5px] font-normal">{laneCount(lane)}</span>
                </h3>
                <ul className="flex flex-col gap-1.5">
                  {lane.items.map((item, i) => (
                    <li key={`${item.kind}-${item.name}-${i}`}>
                      {past ? (
                        <div className={ROW}>
                          <ItemLine item={item} past />
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={onDetail}
                          className={cn(ROW, "transition-opacity duration-150 active:opacity-60")}
                        >
                          <ItemLine item={item} past={false} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

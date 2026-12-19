"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { BottomBar } from "@/components/layout/BottomBar";
import { SubHeader } from "@/components/layout/SubHeader";
import { WideHead } from "@/components/layout/WideHead";
import { Button, Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { BlockedTime, Recommended, RecommendOptions } from "@/types/timetableRecommend";
import { cn } from "@/utils/cn";
import { recommendApi } from "./api";
import { BlockedGrid, cellKey, HOURS } from "./BlockedGrid";
import { Finding } from "./Finding";
import { ResultView } from "./ResultView";

/** 고른 조건. blocked는 빼고 싶은 칸("요일-시")이다 */
type Choice = { cap: number; must: string[]; fill: boolean; online: boolean; blocked: string[] };
const MIN_CAP = 3;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 고른 칸을 서버에 보낼 시간으로 바꾼다. 하루를 통째로 뺐으면 그날의 이른 수업과 늦은 수업도 함께 뺀다. */
function blockedTimes(keys: string[]): BlockedTime[] {
  const picked = new Set(keys);
  const out: BlockedTime[] = [];
  for (let day = 0; day < 5; day += 1) {
    const hours = HOURS.filter((hour) => picked.has(cellKey(day, hour)));
    if (hours.length === HOURS.length) out.push({ day, start: 0, end: 24 * 60 });
    else hours.forEach((hour) => out.push({ day, start: hour * 60, end: (hour + 1) * 60 }));
  }
  return out;
}

/**
 * 시간표 추천: 추천 옵션(시안 5g, 8f) → 계산 중(8f-1) → 추천 결과(5i, 8f-2) 또는 결과 없음(5i-2, 8f-3).
 * 계산 중은 휴대폰에서도 데스크톱 시안의 모양(도는 고리 안의 상상부기)을 쓴다 (2026-12-19).
 */
export function RecommendScreen() {
  const studentId = useRequireStudent();
  const term = useSearchParams().get("term");
  const { data, error } = useQuery({
    queryKey: queryKeys.timetableRecommend(term),
    queryFn: () => recommendApi.options(term),
    enabled: Boolean(studentId),
    retry: false,
  });
  // 고친 조건. 아직 손대지 않았으면 기본값을 쓴다
  const [edited, setEdited] = useState<Choice | null>(null);
  const [results, setResults] = useState<Recommended[] | null>(null);
  const cancelled = useRef(false);
  const find = useMutation({
    mutationFn: async (choice: Choice & { term: string }) => {
      const { blocked, ...rest } = choice;
      // 계산은 금방 끝나기도 하지만, 무엇을 하는지 읽을 시간을 준다
      const [value] = await Promise.all([
        recommendApi.recommend({ ...rest, blocked: blockedTimes(blocked) }),
        wait(900),
      ]);
      return value;
    },
    onSuccess: (value) => {
      if (!cancelled.current) setResults(value.results);
    },
    onError: (e) => toast(errorMessage(e)),
  });

  if (error && !data) {
    return (
      <div className="flex flex-1 flex-col">
        <SubHeader title="시간표 추천" backHref="/timetable" />
        <div className="px-5 pt-6">
          <LoadError error={error} />
        </div>
      </div>
    );
  }
  if (!data) return <Spinner />;

  const base: Choice = {
    cap: data.cap.max,
    must: data.courses.map((course) => course.code),
    fill: true,
    online: true,
    blocked: [],
  };
  const choice = edited ?? base;
  // 입학 전 학기(새내기가 보는 지난 학기의 강의시간표)는 "2026년 2학기"처럼 쓴다
  const when = data.year ? `${data.year}학년 ${data.semester}학기` : data.label;
  const start = () => {
    cancelled.current = false;
    find.mutate({ ...choice, term: data.term });
  };
  const stop = () => {
    cancelled.current = true;
    find.reset();
  };
  const again = () => setResults(null);
  const change = (
    <button
      type="button"
      onClick={again}
      className="press text-primary-strong lg:border-primary-line flex h-11 items-center px-3 text-sm font-bold lg:h-10 lg:rounded-xl lg:border lg:bg-white lg:px-4"
    >
      조건 바꾸기
    </button>
  );

  if (find.isPending) {
    return (
      <Frame wide={`${when} 시간표를 어떻게 짜볼까요?`}>
        <Finding onCancel={stop} />
      </Frame>
    );
  }
  if (results) {
    return (
      <Frame
        narrow={<SubHeader title="시간표 추천" onBack={again} trailing={change} />}
        wide={`${when} 추천 시간표`}
        right={change}
      >
        {results.length > 0 ? (
          <ResultView term={data.term} results={results} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-8 py-16 text-center lg:min-h-[620px] lg:flex-none lg:rounded-[20px] lg:bg-white">
            <h2 className="text-[19px] font-extrabold tracking-[-0.02em] lg:text-[26px]">
              조건에 맞는 시간표가 없어요
            </h2>
            <p className="text-muted text-[14.5px] leading-normal break-keep lg:text-base">
              꼭 넣을 과목이나 빼고 싶은 시간대를 조금 줄여보세요
            </p>
            <button
              type="button"
              onClick={again}
              className="press bg-primary mt-3.5 h-12 rounded-[14px] px-[22px] text-[15px] font-bold text-white"
            >
              조건 바꾸기
            </button>
          </div>
        )}
      </Frame>
    );
  }

  const reset = (
    <button
      type="button"
      onClick={() => setEdited(null)}
      className="text-hint flex h-11 items-center px-3 text-[13.5px] font-semibold transition-opacity duration-150 active:opacity-60 lg:px-0 lg:text-[14.5px] lg:font-bold"
    >
      초기화
    </button>
  );
  return (
    <Frame
      narrow={<SubHeader title="추천 옵션" backHref="/timetable" trailing={reset} />}
      wide={`${when} 시간표를 어떻게 짜볼까요?`}
      right={reset}
    >
      <h2 className="px-6 pt-0.5 text-2xl leading-[1.35] font-extrabold tracking-[-0.03em] lg:hidden">
        {when} 시간표를
        <br />
        어떻게 짜볼까요?
      </h2>
      <div className="flex flex-col px-6 pb-6 lg:grid lg:grid-cols-[420px_minmax(0,1fr)] lg:items-start lg:gap-4 lg:p-0">
        <Fields data={data} choice={choice} onChange={setEdited} />
        <section className="flex flex-col gap-3.5 pt-6 lg:rounded-[20px] lg:bg-white lg:px-6 lg:pt-[22px] lg:pb-5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className={heading}>빼고 싶은 요일·시간</h3>
            <span className="text-hint text-[12.5px] lg:text-[13.5px] lg:font-medium">
              드래그해서 선택해요
            </span>
          </div>
          <BlockedGrid
            value={choice.blocked}
            onChange={(update) =>
              setEdited((previous) => {
                const current = previous ?? base;
                return { ...current, blocked: update(current.blocked) };
              })
            }
          />
        </section>
      </div>
      <div className="contents lg:hidden">
        <BottomBar>
          <Button onClick={start}>시간표 추천받기</Button>
        </BottomBar>
      </div>
      <div className="hidden justify-end lg:flex">
        <button
          type="button"
          onClick={start}
          className="press bg-primary h-[52px] rounded-[14px] px-[26px] text-[15.5px] font-bold text-white"
        >
          시간표 추천받기
        </button>
      </div>
    </Frame>
  );
}

const heading = "text-base font-bold lg:text-[17px] lg:font-extrabold";

/** 화면의 틀: 휴대폰의 머리(narrow)와 데스크톱의 머리(wide, right). 계산 중에는 휴대폰의 머리를 두지 않는다. */
function Frame({
  narrow,
  wide,
  right,
  children,
}: {
  narrow?: ReactNode;
  wide: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      data-wide
      className="flex flex-1 flex-col bg-white sm:rounded-t-[20px] lg:gap-[18px] lg:bg-transparent lg:px-7 lg:pt-6 lg:pb-7"
    >
      <div className="contents lg:hidden">{narrow}</div>
      <WideHead backHref="/timetable" backLabel="시간표" title={wide} right={right} />
      {children}
    </div>
  );
}

/** 최대 학점, 꼭 넣을 과목, 포함할 강의 */
function Fields({
  data,
  choice,
  onChange,
}: {
  data: RecommendOptions;
  choice: Choice;
  onChange: (next: Choice) => void;
}) {
  const step = (by: number) =>
    onChange({ ...choice, cap: Math.min(data.cap.max, Math.max(MIN_CAP, choice.cap + by)) });
  const toggle = (code: string) =>
    onChange({
      ...choice,
      must: choice.must.includes(code)
        ? choice.must.filter((c) => c !== code)
        : [...choice.must, code],
    });
  const stepButton =
    "press flex size-11 flex-none items-center justify-center rounded-xl bg-white text-[22px] font-semibold disabled:text-line-strong lg:size-[46px]";
  return (
    <section className="flex flex-col pt-5 lg:rounded-[20px] lg:bg-white lg:px-6 lg:pt-[22px] lg:pb-2.5">
      <h3 className={heading}>최대 학점</h3>
      <div className="bg-surface mt-2.5 flex items-center justify-between rounded-[14px] p-1.5">
        <button
          type="button"
          aria-label="학점 줄이기"
          disabled={choice.cap <= MIN_CAP}
          onClick={() => step(-1)}
          className={stepButton}
        >
          −
        </button>
        <span aria-live="polite" className="text-base font-semibold">
          <b className="text-[26px] font-extrabold tracking-[-0.02em]">{choice.cap}</b>학점
        </span>
        <button
          type="button"
          aria-label="학점 늘리기"
          disabled={choice.cap >= data.cap.max}
          onClick={() => step(1)}
          className={stepButton}
        >
          +
        </button>
      </div>
      {data.cap.max > data.cap.base && (
        <p className="text-success-deep mt-2.5 text-[12.5px] leading-[1.45] font-semibold lg:text-[13.5px]">
          직전 학기 평점이 4점이 넘기에 {data.cap.max}학점까지 들을 수 있어요
        </p>
      )}
      {data.courses.length > 0 && (
        <>
          <h3 className={cn(heading, "pt-6 pb-1.5")}>꼭 넣을 과목</h3>
          {data.courses.map((course) => {
            const on = choice.must.includes(course.code);
            const detail = [course.tag, course.credits !== null ? `${course.credits}학점` : null];
            return (
              <button
                key={course.code}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(course.code)}
                className="flex min-h-[52px] items-center gap-3 py-2 text-left"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-6 flex-none items-center justify-center rounded-lg border-2 text-[13px] font-extrabold text-white transition-colors duration-200",
                    on ? "border-primary bg-primary" : "border-line-strong bg-white",
                  )}
                >
                  {on && "✓"}
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-[15px] font-bold break-keep">{course.name}</span>
                  <span className="text-hint text-[12.5px] lg:text-[13px] lg:font-medium">
                    {detail.filter(Boolean).join(" · ")}
                  </span>
                </span>
              </button>
            );
          })}
        </>
      )}
      <h3 className={cn(heading, "pt-[18px] pb-2")}>포함할 강의</h3>
      <Switch
        label="남은 학점은 추천 과목으로 채우기"
        sub="졸업요건에 부족한 과목부터 넣어요"
        on={choice.fill}
        onClick={() => onChange({ ...choice, fill: !choice.fill })}
      />
      <Switch
        label="온라인 강의"
        sub="시간이 정해지지 않은 강의도 넣어요"
        on={choice.online}
        onClick={() => onChange({ ...choice, online: !choice.online })}
      />
    </section>
  );
}

function Switch({
  label,
  sub,
  on,
  onClick,
}: {
  label: string;
  sub: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className="border-surface-2 flex min-h-14 items-center gap-3 border-t py-3 text-left"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[14.5px] font-bold">{label}</span>
        <span className="text-hint text-[12.5px] lg:text-[13px] lg:font-medium">{sub}</span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "flex h-7 w-12 flex-none items-center rounded-full p-[3px] transition-colors duration-200",
          on ? "bg-primary" : "bg-line-strong",
        )}
      >
        <span
          className={cn(
            "size-[22px] rounded-full bg-white transition-transform duration-200",
            on && "translate-x-5",
          )}
        />
      </span>
    </button>
  );
}

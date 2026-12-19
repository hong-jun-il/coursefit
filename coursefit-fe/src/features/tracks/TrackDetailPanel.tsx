"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Chevron, Spinner } from "@/components/ui";
import { BackIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { MajorBadge } from "@/features/roadmap/components/MajorBadge";
import { queryKeys } from "@/lib/queryKeys";
import type { TrackCourse, TrackDetail } from "@/types/track";
import { cn } from "@/utils/cn";
import { tracksApi } from "./api";

const MAJOR = { basic: "전기", required: "전필", elective: "전선" } as const;

function Heading({ children }: { children: ReactNode }) {
  return <h3 className="text-[17px] font-extrabold tracking-[-0.02em]">{children}</h3>;
}

/** 한 학기의 과목. 내 로드맵의 학기 칸과 같은 줄 모양이다 (시안 8b, 8k). */
function Term({ semester, courses }: { semester: number; courses: TrackCourse[] }) {
  return (
    <div className="flex min-w-0 flex-col gap-[5px] rounded-[14px] px-1.5 py-2">
      <h5 className="flex min-h-7 items-center px-1 text-sm font-bold">{semester}학기</h5>
      {courses.map((course) => (
        <div
          key={course.name}
          className="bg-surface flex min-h-[34px] items-center gap-1.5 rounded-[9px] py-1.5 pr-[9px] pl-2.5"
        >
          <span className="min-w-0 flex-1 text-[13px] leading-[1.3] font-semibold wrap-anywhere break-keep">
            {course.name}
          </span>
          <MajorBadge major={MAJOR[course.category]} />
        </div>
      ))}
    </div>
  );
}

function Body({
  track,
  action,
  onOpen,
}: {
  track: TrackDetail;
  action: ReactNode;
  onOpen: (id: string) => void;
}) {
  const { certification } = track;
  return (
    <>
      <div className="flex items-center gap-4 pb-[18px]">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-hint text-sm font-semibold">
            {[...new Set([track.college, track.division ?? ""])].filter(Boolean).join(" · ")}
          </span>
          <h2 className="text-[30px] leading-tight font-extrabold tracking-[-0.03em]">
            {track.name}
          </h2>
          {track.goals.map((goal) => (
            <p
              key={goal}
              className="text-muted text-[15.5px] leading-normal font-medium break-keep"
            >
              {goal}
            </p>
          ))}
        </div>
        {action}
      </div>
      {track.careers.length > 0 && (
        <section className="flex flex-col gap-2.5 pb-6">
          <Heading>졸업 후 진로</Heading>
          <ul className="flex flex-wrap gap-1.5">
            {track.careers.map((name) => (
              <li
                key={name}
                className="bg-surface rounded-[10px] px-3 py-2 text-sm leading-[1.2] font-semibold"
              >
                {name}
              </li>
            ))}
          </ul>
        </section>
      )}
      {track.years.length > 0 && (
        <section className="flex flex-col gap-3">
          <Heading>4년 동안 배우는 과목</Heading>
          {/*
            학년마다 칸 하나. 1학기와 2학기의 시작 줄을 옆 칸과 함께 맞춘다.
            판이 넓으면(1440px 화면) 네 칸을 한 줄에, 좁으면 두 칸씩 놓는다. 네 칸이 좁으면 영어 과목명이 낱말 중간에서 끊긴다.
          */}
          <div className="grid grid-cols-2 gap-x-3 gap-y-3 @3xl:grid-cols-4">
            {track.years.map(({ year, terms }) => (
              <section
                key={year}
                aria-label={`${year}학년`}
                className="border-line row-span-3 grid min-w-0 grid-rows-subgrid gap-y-0.5 rounded-[20px] border bg-white px-1 pt-3 pb-1"
              >
                <h4 className="px-2.5 py-1 text-lg font-extrabold tracking-[-0.03em]">
                  {year}학년
                </h4>
                <Term semester={1} courses={terms[0]} />
                <Term semester={2} courses={terms[1]} />
              </section>
            ))}
          </div>
        </section>
      )}
      {(certification.options.length > 0 || track.pairs.length > 0) && (
        <div className="grid grid-cols-1 gap-x-8 gap-y-6 pt-6 @lg:grid-cols-2">
          {certification.options.length > 0 && (
            <section className="flex flex-col">
              <Heading>
                {certification.min ? `졸업 인증 · ${certification.min}개 이상` : "졸업 인증"}
              </Heading>
              <ul className="text-muted flex flex-col text-[14.5px] leading-normal font-medium break-keep">
                {certification.options.map((text) => (
                  <li key={text} className="pt-2.5">
                    {text}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {track.pairs.length > 0 && (
            <section className="flex flex-col">
              <Heading>잘 맞는 2트랙</Heading>
              <ul className="flex flex-col pt-1">
                {track.pairs.map((pair) => (
                  <li key={pair.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(pair.id)}
                      className="hover:bg-surface/70 flex min-h-9 w-full items-center gap-2.5 rounded-lg text-left transition-colors duration-200"
                    >
                      <span className="text-[14.5px] font-bold">{pair.name}</span>
                      {pair.career && (
                        <span className="text-hint min-w-0 truncate text-[13.5px] font-medium">
                          {pair.career}
                        </span>
                      )}
                      <Chevron size={16} className="text-hint ml-auto flex-none -rotate-90" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  );
}

/**
 * 데스크톱의 트랙 상세 (시안 8k): 트랙을 고르는 목록 오른쪽에 늘 떠 있다. 휴대폰에서는 TrackDetailView가 위에 겹쳐 열린다.
 * "잘 맞는 2트랙"을 누르면 이 판 안에서 그 트랙으로 넘어가고, 왼쪽 위의 뒤로 가기로 돌아온다.
 * 보여 줄 트랙이 바뀌면 key를 바꿔 처음 트랙부터 다시 연다.
 */
export function TrackDetailPanel({
  unitId,
  action,
  className,
}: {
  unitId: string;
  /** 처음 연 트랙을 고르는 버튼 */
  action?: { label: string; disabled?: boolean; onClick: () => void };
  className?: string;
}) {
  const [trail, setTrail] = useState([unitId]);
  const current = trail[trail.length - 1];
  const { data, error } = useQuery({
    queryKey: queryKeys.track(current),
    queryFn: () => tracksApi.detail(current),
    staleTime: Infinity,
    // 다른 트랙을 누르는 동안 앞의 트랙을 그대로 두어 판이 번쩍이지 않게 한다
    placeholderData: keepPreviousData,
  });
  const shown = data?.id === current ? data : undefined;

  return (
    // 트랙이 바뀌면 판을 새로 그려서 맨 위부터 보이게 한다
    <div
      key={current}
      className={cn(
        "@container flex min-w-0 flex-col overflow-y-auto overscroll-contain rounded-[20px] bg-white px-[30px] pt-7 pb-8",
        className,
      )}
    >
      {trail.length > 1 && (
        <button
          type="button"
          onClick={() => setTrail(trail.slice(0, -1))}
          aria-label="앞의 트랙으로"
          className="hover:bg-surface -mt-2 mb-1 -ml-2 flex size-9 flex-none items-center justify-center rounded-lg transition-colors duration-200"
        >
          <BackIcon size={20} />
        </button>
      )}
      {error && !data ? (
        <LoadError error={error} />
      ) : data ? (
        <Body
          track={data}
          onOpen={(id) => setTrail([...trail, id])}
          action={
            action &&
            shown &&
            current === unitId && (
              <button
                type="button"
                disabled={action.disabled}
                onClick={action.onClick}
                className="press bg-primary disabled:bg-line-strong h-12 flex-none rounded-xl px-5 text-[15px] font-bold whitespace-nowrap text-white"
              >
                {action.label}
              </button>
            )
          }
        />
      ) : (
        <Spinner />
      )}
    </div>
  );
}

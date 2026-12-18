"use client";

import { AnimatePresence } from "motion/react";
import Image from "next/image";
import { useParams } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";
import { BottomBar } from "@/components/layout/BottomBar";
import { SubHeader } from "@/components/layout/SubHeader";
import { WideHead } from "@/components/layout/WideHead";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { Button, Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { useProgram, useSaveProgram } from "@/hooks/usePrograms";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { dayLabel, periodLabel } from "@/utils/date";
import { DeadlineBadge } from "./components/DeadlineBadge";
import { PosterViewer } from "./components/PosterViewer";

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-line flex min-h-11 items-center justify-between gap-4 border-t py-2 first:border-t-0">
      <dt className="text-muted flex-none text-sm">{label}</dt>
      <dd className="text-right text-[14.5px] font-bold">{children}</dd>
    </div>
  );
}

/** 6h 비교과 상세: 담기는 여기서, 신청은 학교 시스템에서 한다. */
export function ProgramDetailScreen() {
  const studentId = useRequireStudent();
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const { data, error } = useProgram(id, Boolean(studentId));
  const save = useSaveProgram();
  const [posterOpen, setPosterOpen] = useState(false);
  const desktop = useIsDesktop();
  const closePoster = useCallback(() => setPosterOpen(false), []);

  if (error && !data) {
    return (
      <div className="flex flex-1 flex-col">
        <SubHeader title="비교과 프로그램" backHref="/home/programs" />
        <div className="px-5 pt-6">
          <LoadError error={error} />
        </div>
      </div>
    );
  }
  if (!data) return <Spinner />;

  const { program, points } = data;
  // 세부 부서 이름에는 기관 이름이 이미 들어 있어서, 있으면 그것만 보여준다
  const group = program.department ?? program.institution;
  const target = [program.target, ...program.target_limits].filter(Boolean).join(" · ");
  const after = Math.max(0, points.short - (program.points ?? 0));
  const place = data.roadmap_term;
  const showPoints = program.points !== null && points.short > 0;

  const cover = (
    <>
      {program.cover_url && (
        <div className="border-line bg-surface relative mx-5 mt-1 h-[142px] overflow-hidden rounded-2xl border lg:m-0 lg:h-[300px]">
          <Image
            src={program.cover_url}
            alt={`${program.title} 포스터`}
            fill
            sizes="(max-width: 1023px) 430px, 900px"
            className="object-cover object-top"
            priority
          />
          {program.poster_url && (
            <button
              type="button"
              onClick={() => setPosterOpen(true)}
              className="text-ink press absolute right-2.5 bottom-2.5 flex h-8 items-center rounded-full bg-white px-3 text-[13px] font-bold shadow-[0_1px_4px_rgba(3,46,110,0.18)] lg:right-3.5 lg:bottom-3.5 lg:h-[38px] lg:px-3.5 lg:text-[13.5px]"
            >
              포스터 전체 보기
            </button>
          )}
        </div>
      )}
    </>
  );
  const heading = (
    <div className="flex flex-col gap-2 px-5 pt-4 lg:px-0 lg:pt-5">
      <div className="flex items-center gap-1.5">
        <DeadlineBadge dDay={program.d_day} open={program.open} />
        {program.points !== null && (
          <span className="bg-primary-soft text-primary-strong rounded-md px-[7px] py-[3px] text-xs font-bold">
            +{program.points}P
          </span>
        )}
      </div>
      <h2 className="text-[22px] leading-[1.35] font-extrabold tracking-[-0.03em] lg:text-[28px] lg:leading-[1.3]">
        {program.title}
      </h2>
      {group && <p className="text-muted text-[13.5px] lg:text-[14.5px]">{group}</p>}
    </div>
  );
  const info = (
    <dl className="bg-surface mx-5 mt-3.5 flex flex-col rounded-2xl px-4 py-0.5 lg:m-0 lg:rounded-[20px] lg:bg-white lg:px-6 lg:py-2">
      {program.apply_end && (
        <InfoRow label="신청 기간">
          {program.open ? `${dayLabel(program.apply_end)}까지` : "마감했어요"}
        </InfoRow>
      )}
      {program.run_start && (
        <InfoRow label="운영 일시">{periodLabel(program.run_start, program.run_end)}</InfoRow>
      )}
      {program.place && <InfoRow label="장소">{program.place}</InfoRow>}
      {target && <InfoRow label="대상">{target}</InfoRow>}
      {program.category && (
        <InfoRow label="분류">
          {[program.category, program.subcategory].filter(Boolean).join(" · ")}
        </InfoRow>
      )}
    </dl>
  );
  const summary = (
    <>
      {program.summary && (
        <section className="flex flex-col gap-1.5 px-5 pt-4 lg:gap-2 lg:px-0 lg:pt-[26px]">
          <h3 className="text-[15px] font-bold lg:text-[17px] lg:font-extrabold">프로그램 소개</h3>
          <p className="text-body text-sm leading-[1.6] whitespace-pre-line lg:text-base lg:leading-[1.75]">
            {program.summary}
          </p>
        </section>
      )}
    </>
  );
  const note = (
    <>
      {(place || showPoints) && (
        <p className="bg-primary-soft text-primary-deep mx-5 mt-3.5 rounded-[14px] px-4 py-3 text-[13.5px] leading-normal lg:m-0 lg:text-[14.5px] lg:leading-[1.55]">
          {place && (
            <>
              <b>
                {place.year}학년 {place.term}학기
              </b>{" "}
              로드맵에 {program.saved ? "들어 있어요." : "들어가요."}{" "}
            </>
          )}
          {showPoints && (
            <>
              목표까지 남은 포인트가{" "}
              <b>
                {points.short}P에서 {after}P
              </b>
              로 줄어요.
            </>
          )}
        </p>
      )}
    </>
  );
  const warn = (
    <div className="px-5 pt-4 pb-4 lg:p-0">
      <p className="bg-warn-soft text-warn rounded-[10px] px-3 py-2 text-[12.5px] leading-normal">
        신청은 스마트자기관리시스템에서 따로 해야 해요.
      </p>
    </div>
  );
  const actions = (
    <>
      <a
        href={program.url}
        target="_blank"
        rel="noopener noreferrer"
        className="press bg-surface flex h-14 flex-1 items-center justify-center rounded-2xl text-[15.5px] font-bold"
      >
        신청하러 가기 ↗
      </a>
      <Button
        variant={program.saved ? "secondary" : "primary"}
        block={false}
        aria-pressed={program.saved}
        onClick={() => save.mutate({ id: program.id, saved: !program.saved })}
        className="flex-1 text-[15.5px]"
      >
        {program.saved ? "담김 ✓" : "로드맵에 담기"}
      </Button>
    </>
  );
  const poster = (
    <AnimatePresence>
      {posterOpen && program.poster_url && (
        <PosterViewer
          src={program.poster_url}
          title={program.topic ?? program.title}
          onClose={closePoster}
        />
      )}
    </AnimatePresence>
  );

  // 데스크톱: 왼쪽에 포스터와 소개, 오른쪽에 일정과 담기. 오른쪽은 스크롤을 따라온다 (시안 8l-1)
  if (desktop) {
    return (
      <div data-wide className="flex flex-1 flex-col gap-[18px] px-7 pt-6 pb-7">
        <WideHead backHref="/home/programs" backLabel="비교과 프로그램" />
        <div className="grid grid-cols-[minmax(0,1fr)_380px] items-start gap-4">
          <div className="flex flex-col rounded-[20px] bg-white px-7 pt-6 pb-7">
            {cover}
            {heading}
            {summary}
          </div>
          <div className="sticky top-6 flex flex-col gap-4">
            {info}
            <div className="flex flex-col gap-3 rounded-[20px] bg-white p-5">
              {note}
              {warn}
              <div className="flex flex-col-reverse gap-2 [&>*]:h-[52px] [&>*]:flex-none [&>*]:rounded-[14px]">
                {actions}
              </div>
            </div>
          </div>
        </div>
        {poster}
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="비교과 프로그램" backHref="/home/programs" />
      {cover}
      {heading}
      {info}
      {summary}
      {note}
      {warn}
      <BottomBar>{actions}</BottomBar>
      {poster}
    </div>
  );
}

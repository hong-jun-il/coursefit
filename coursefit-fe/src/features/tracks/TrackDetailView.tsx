"use client";

import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { backButton, backHeader } from "@/components/layout/SubHeader";
import { Button, Spinner } from "@/components/ui";
import { BackIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { useSheet } from "@/hooks/useSheet";
import { queryKeys } from "@/lib/queryKeys";
import type { TrackCourse, TrackDetail } from "@/types/track";
import { cn } from "@/utils/cn";
import { tracksApi } from "./api";

const BADGE = {
  basic: { label: "전기", tone: "bg-primary-soft text-primary-strong" },
  required: { label: "전필", tone: "bg-danger-soft text-danger" },
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-[20px] bg-white px-5 py-[18px]">
      <h3 className="text-base font-bold">{title}</h3>
      {children}
    </section>
  );
}

/** 한 학기의 과목. 학기마다 상자로 묶어 1학기와 2학기가 섞여 보이지 않게 한다. */
function Term({ semester, courses }: { semester: number; courses: TrackCourse[] }) {
  return (
    <div className="bg-surface flex min-w-0 flex-1 flex-col gap-2 rounded-xl px-3 pt-2.5 pb-3">
      <h5 className="text-primary-strong text-[13px] font-extrabold">{semester}학기</h5>
      <ul className="flex flex-col gap-2">
        {courses.map((course) => {
          const badge = course.category === "elective" ? null : BADGE[course.category];
          return (
            <li
              key={course.name}
              className={cn(
                "text-[13px] leading-[1.4] wrap-anywhere break-keep",
                badge ? "font-semibold" : "text-muted font-medium",
              )}
            >
              {course.name}
              {badge && (
                <span
                  className={cn(
                    "ml-[5px] inline-block rounded-[5px] px-[5px] text-[11px] leading-[17px] font-bold",
                    badge.tone,
                  )}
                >
                  {badge.label}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Body({ track, onOpen }: { track: TrackDetail; onOpen: (id: string) => void }) {
  const { certification } = track;
  return (
    <>
      <div className="flex flex-col bg-white px-6 pb-5">
        <span className="text-muted mt-1 text-[13.5px] font-semibold">
          {[...new Set([track.college, track.division ?? ""])].filter(Boolean).join(" · ")}
        </span>
        <h2 className="mt-1 text-[28px] leading-tight font-extrabold tracking-[-0.03em]">
          {track.name}
        </h2>
        {track.goals.map((goal) => (
          <p key={goal} className="text-body mt-2 text-[15px] leading-normal break-keep">
            {goal}
          </p>
        ))}
      </div>
      <div className="flex flex-col gap-2.5 px-4 pt-3">
        {track.careers.length > 0 && (
          <Section title="졸업 후 진로">
            <ul className="flex flex-wrap gap-1.5">
              {track.careers.map((name) => (
                <li
                  key={name}
                  className="bg-surface rounded-[9px] px-[11px] py-[7px] text-[13px] font-semibold"
                >
                  {name}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {track.years.length > 0 && (
          <section className="flex flex-col rounded-[20px] bg-white px-4 pt-[18px] pb-1">
            <h3 className="px-1 pb-1 text-base font-bold">4년 동안 배우는 과목</h3>
            {track.years.map(({ year, terms }) => (
              <div key={year} className="flex flex-col gap-2 pt-2 pb-3">
                <h4 className="px-1 text-[15px] font-bold">{year}학년</h4>
                <div className="flex gap-2">
                  <Term semester={1} courses={terms[0]} />
                  <Term semester={2} courses={terms[1]} />
                </div>
              </div>
            ))}
          </section>
        )}
        {certification.options.length > 0 && (
          <Section
            title={certification.min ? `졸업 인증 · ${certification.min}개 이상` : "졸업 인증"}
          >
            <ul className="text-body flex flex-col gap-2.5 text-sm leading-normal break-keep">
              {certification.options.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </Section>
        )}
        {track.pairs.length > 0 && (
          <section className="flex flex-col rounded-[20px] bg-white px-5 pt-[18px] pb-2">
            <h3 className="pb-1 text-base font-bold">잘 맞는 2트랙</h3>
            <ul className="flex flex-col">
              {track.pairs.map((pair) => (
                <li key={pair.id} className="border-surface-2 border-t first:border-t-0">
                  <button
                    type="button"
                    onClick={() => onOpen(pair.id)}
                    className="flex min-h-[52px] w-full items-center gap-2.5 py-1.5 text-left transition-opacity duration-150 active:opacity-60"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-[15px] font-semibold">{pair.name}</span>
                      {pair.career && (
                        <span className="text-muted text-[12.5px]">{pair.career}</span>
                      )}
                    </span>
                    <span aria-hidden="true" className="text-hint text-base">
                      ›
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}

/**
 * 1f-4 트랙 상세: 고르기 전에 무엇을 배우는 트랙인지 본다. 트랙을 고르는 화면 위에 겹쳐서 연다.
 * "잘 맞는 2트랙"을 누르면 그 트랙으로 넘어가고, 뒤로 가면 앞의 트랙으로 돌아온다. AnimatePresence 안에 둔다.
 */
export function TrackDetailView({
  unitId,
  action,
  onClose,
}: {
  unitId: string;
  /** 처음 연 트랙을 고르는 버튼 */
  action?: { label: string; disabled?: boolean; onClick: () => void };
  onClose: () => void;
}) {
  const [trail, setTrail] = useState([unitId]);
  const current = trail[trail.length - 1];
  const back = () => (trail.length > 1 ? setTrail(trail.slice(0, -1)) : onClose());
  const panel = useSheet(back);
  const { data, error } = useQuery({
    queryKey: queryKeys.track(current),
    queryFn: () => tracksApi.detail(current),
    staleTime: Infinity,
  });

  return (
    <motion.div
      className="fixed inset-0 z-30 flex justify-center pl-[var(--side,0px)]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.15, ease: "easeOut" } }}
      transition={{ duration: 0.2 }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={data ? `${data.name} 상세` : "트랙 상세"}
        tabIndex={-1}
        className="bg-surface w-full max-w-[430px] overflow-y-auto overscroll-contain outline-none"
      >
        {/* 트랙이 바뀌면 새로 그려서 맨 위부터 보이게 한다 */}
        <div key={current} className="flex min-h-full flex-col">
          <header className={cn(backHeader, "sm:rounded-none")}>
            <button type="button" onClick={back} aria-label="뒤로" className={backButton}>
              <BackIcon size={22} />
            </button>
          </header>
          {error ? (
            <div className="px-5 pt-6">
              <LoadError error={error} />
            </div>
          ) : data ? (
            <Body track={data} onOpen={(id) => setTrail([...trail, id])} />
          ) : (
            <Spinner />
          )}
          {action && current === unitId && data && (
            <footer className="bg-surface sticky bottom-0 mt-auto px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              <Button disabled={action.disabled} onClick={action.onClick}>
                {action.label}
              </Button>
            </footer>
          )}
        </div>
      </div>
    </motion.div>
  );
}

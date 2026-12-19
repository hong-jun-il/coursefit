"use client";

import { motion } from "motion/react";

const HOURS = [9, 10, 11, 12, 1, 2, 3, 4, 5];
const DAYS = ["월", "화", "수", "목", "금"];

type Props = { busy: boolean; onBring: () => void; onFind: () => void };

/** 휴대폰의 빈 시간표 (시안 5a-1): 빈 표 한가운데에 안내를 둔다. 데스크톱은 주간표 위에 안내만 얹는다 (8e-2). */
export function EmptyTimetable(props: Props) {
  return (
    <motion.div
      key="empty"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      className="border-surface-2 mx-4 mt-3 flex flex-col overflow-hidden rounded-2xl border"
    >
      <div
        aria-hidden="true"
        className="border-surface-2 text-muted grid h-8 grid-cols-[28px_repeat(5,minmax(0,1fr))] border-b text-xs font-bold"
      >
        <span />
        {DAYS.map((day) => (
          <span key={day} className="flex items-center justify-center">
            {day}
          </span>
        ))}
      </div>
      <div className="relative grid h-[432px] grid-cols-[28px_minmax(0,1fr)]">
        <div aria-hidden="true" className="text-hint flex flex-col text-[11px]">
          {HOURS.map((hour) => (
            <span key={hour} className="h-12 pt-[3px] pl-1.5">
              {hour}
            </span>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="[background-image:linear-gradient(var(--color-surface-2)_1px,transparent_1px),linear-gradient(90deg,var(--color-surface-2)_1px,transparent_1px)] [background-size:100%_48px,20%_100%]"
        />
        <div className="absolute inset-y-0 right-0 left-7 flex flex-col items-center justify-center px-6">
          <Invite {...props} />
        </div>
      </div>
    </motion.div>
  );
}

/** 빈 시간표의 안내와 버튼 (시안 5a-1, 8e-2). */
export function Invite({ busy, onBring, onFind }: Props) {
  return (
    <div className="flex flex-col items-center gap-1.5 text-center lg:gap-2">
      <p className="text-[17px] font-extrabold tracking-[-0.02em] lg:text-[19px]">
        이번 학기 강의를 담아보세요
      </p>
      <p className="text-muted text-[13.5px] leading-normal lg:text-[14.5px]">
        로드맵에 담아 둔 과목을 불러오면
        <br />
        시간표가 바로 채워져요
      </p>
      <div className="mt-2.5 flex gap-2 lg:mt-3.5">
        <button
          type="button"
          disabled={busy}
          onClick={onBring}
          className="press bg-primary flex h-11 items-center rounded-xl px-4 text-[14.5px] font-bold whitespace-nowrap text-white disabled:opacity-60 lg:h-12 lg:rounded-[14px] lg:px-5 lg:text-[15px]"
        >
          로드맵에서 불러오기
        </button>
        <button
          type="button"
          onClick={onFind}
          className="press border-primary-line text-primary-strong lg:bg-surface lg:text-ink flex h-11 items-center rounded-xl border bg-white px-4 text-[14.5px] font-bold whitespace-nowrap lg:h-12 lg:rounded-[14px] lg:border-transparent lg:px-5 lg:text-[15px]"
        >
          강의 찾기
        </button>
      </div>
    </div>
  );
}

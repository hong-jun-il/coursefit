"use client";

import { motion } from "motion/react";
import { useId } from "react";
import { CloseIcon } from "@/components/ui/icons";
import { useSheet } from "@/hooks/useSheet";
import type { CertMatch, CertTrack, HomeView } from "@/types/home";
import { cn } from "@/utils/cn";
import { shortUnitName } from "@/utils/korean";

type Certs = NonNullable<HomeView["requirements"]["certs"]>;

const BADGE: Record<CertMatch["state"], { text: string; className: string }> = {
  done: { text: "이수", className: "bg-surface-2 text-muted" },
  current: { text: "수강 중", className: "bg-primary-soft text-primary-strong" },
  planned: { text: "계획", className: "bg-primary-soft text-primary-strong" },
};

/** 선택지 한 줄: 기준 이름, 그 아래로 로드맵에서 이어 볼 수 있는 항목, 오른쪽에 가장 앞선 상태. */
function Option({ text, matches }: CertTrack["options"][number]) {
  const badge = matches.length > 0 ? BADGE[matches[0].state] : null;
  return (
    <li className="border-surface-2 flex min-h-11 items-center gap-2.5 border-t py-1.5 first:border-t-0">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[14.5px] font-semibold">{text}</span>
        {matches.map((m) => (
          <span
            key={`${m.name}-${m.year}-${m.term}`}
            className="text-primary-strong text-[12.5px] font-semibold"
          >
            {m.name} · {m.year}학년 {m.term}학기
          </span>
        ))}
      </span>
      {badge && (
        <span
          className={cn(
            "flex-none rounded-md px-[7px] py-0.5 text-[11.5px] font-bold",
            badge.className,
          )}
        >
          {badge.text}
        </span>
      )}
    </li>
  );
}

function Track({ track }: { track: CertTrack }) {
  return (
    <section className="bg-surface flex flex-col rounded-2xl px-4 pt-3.5 pb-2">
      <div className="flex items-baseline justify-between gap-2 pb-2">
        <h3 className="text-[15.5px] font-extrabold">
          {track.slot}트랙 {shortUnitName(track.name)}
        </h3>
        {track.passed ? (
          <span className="text-success flex-none text-[12.5px] font-bold">통과 ✓</span>
        ) : (
          track.min !== null && (
            <span className="text-muted flex-none text-[12.5px] font-bold">
              {track.min === track.options.length ? "모두" : `${track.min}개 이상`}
            </span>
          )
        )}
      </div>
      <ul className="flex flex-col rounded-xl bg-white px-3">
        {track.options.length > 0 ? (
          track.options.map((option) => <Option key={option.text} {...option} />)
        ) : (
          <li className="text-muted flex min-h-11 items-center py-1.5 text-[13.5px]">
            인증 기준은 트랙 사무실에 확인해 주세요.
          </li>
        )}
      </ul>
    </section>
  );
}

/**
 * 2g 트랙 졸업 인증: 트랙마다의 인증기준과, 로드맵에 담은 것 가운데 그 기준을 채울 것으로 보이는 항목.
 * 데스크톱에서 트랙이 둘이면 창을 넓혀 두 트랙을 나란히 놓는다.
 */
export function CertificationModal({ certs, onClose }: { certs: Certs; onClose: () => void }) {
  const dialog = useSheet(onClose);
  const titleId = useId();
  const { submit_term: when } = certs;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center px-4 pl-[calc(var(--side,0px)+16px)]">
      <motion.button
        type="button"
        aria-label="닫기"
        onClick={onClose}
        className="bg-ink/45 absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: 0.15, ease: "easeOut" } }}
        transition={{ duration: 0.2 }}
      />
      <motion.div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-[86dvh] w-full max-w-[398px] flex-col gap-3 overflow-y-auto overscroll-contain rounded-[20px] bg-white px-[18px] pt-[22px] pb-[18px] outline-none",
          certs.tracks.length > 1 && "lg:max-w-[760px] lg:px-6 lg:pt-6 lg:pb-6",
        )}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15, ease: "easeOut" } }}
        transition={{ duration: 0.2, ease: "easeOut" }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="text-muted absolute top-2.5 right-2 flex size-11 items-center justify-center"
        >
          <CloseIcon size={20} />
        </button>
        <div className="flex flex-col gap-1 pr-10">
          <h2 id={titleId} className="text-xl font-extrabold tracking-[-0.02em]">
            트랙 졸업 인증
          </h2>
          <p className="text-muted text-[13.5px]">
            {when.current ? "이번 학기" : `${when.year}학년 ${when.term}학기`}에 학교에 제출해요.
          </p>
        </div>
        <div
          className={cn(
            "flex flex-col gap-3",
            certs.tracks.length > 1 && "lg:grid lg:grid-cols-2 lg:items-start lg:gap-4",
          )}
        >
          {certs.tracks.map((track) => (
            <Track key={track.slot} track={track} />
          ))}
        </div>
      </motion.div>
    </div>
  );
}

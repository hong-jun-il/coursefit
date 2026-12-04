"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import Image from "next/image";
import { useRef, useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Button, lift, Notice, Spinner } from "@/components/ui";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { Unit } from "@/types/onboarding";
import type { SimulateResult, TrackCandidate } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { roadmapApi } from "./api";
import { Pending } from "./components/Pending";
import { TrackChangeResult } from "./components/TrackChangeResult";

type Slot = 1 | 2;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 지금 트랙을 그대로 두는 줄. "바꾸기"를 누르면 이 트랙을 바꾸는 쪽으로 넘어간다. */
function KeepRow({ unit, onChange }: { unit: Unit; onChange: () => void }) {
  return (
    <div className="bg-surface flex min-h-[52px] items-center gap-2.5 rounded-[14px] px-4">
      <span className="flex-1 text-[15.5px] font-bold">{unit.name}</span>
      <span className="text-hint text-[13px] font-semibold">그대로</span>
      <button
        type="button"
        onClick={onChange}
        className="text-primary min-h-11 text-[13px] font-bold"
      >
        바꾸기 ›
      </button>
    </div>
  );
}

function CandidateList({
  candidates,
  chosen,
  onChoose,
}: {
  candidates: TrackCandidate[];
  chosen: string | null;
  onChoose: (id: string) => void;
}) {
  if (candidates.length === 0) {
    return <p className="text-muted py-2 text-sm">같은 학부에 바꿀 수 있는 다른 트랙이 없어요.</p>;
  }
  return (
    <ul className="flex flex-col gap-2">
      {candidates.map((candidate) => {
        const selected = candidate.id === chosen;
        return (
          <li key={candidate.id}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onChoose(candidate.id)}
              className={cn(
                "flex min-h-[60px] w-full items-center gap-2.5 rounded-[14px] border-[1.5px] px-4 py-2 text-left active:scale-[0.98]",
                lift,
                selected
                  ? "border-primary bg-primary-soft"
                  : "border-line hover:border-line-strong bg-white",
              )}
            >
              <span className="flex flex-1 flex-col gap-0.5">
                <span className={cn("text-[15.5px] font-bold", selected && "text-primary-deep")}>
                  {candidate.name}
                </span>
                <span className="text-hint text-[12.5px]">
                  {candidate.recognized > 0
                    ? `들은 과목 ${candidate.recognized}개가 그대로 인정돼요`
                    : "그대로 인정되는 과목이 없어요"}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-6 flex-none items-center justify-center rounded-full border-[1.5px] text-[13px] font-extrabold text-white",
                  selected ? "border-primary bg-primary" : "border-line-strong bg-white",
                )}
              >
                {selected && "✓"}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** 3d 트랙 바꿔보기: 실제로 바꾸지 않고, 바꿨을 때의 졸업요건을 미리 계산한다. */
export function TrackChangeScreen() {
  const studentId = useRequireStudent();
  const { data, error } = useQuery({
    queryKey: queryKeys.trackChange,
    queryFn: roadmapApi.trackChange,
    enabled: Boolean(studentId),
    retry: false,
  });
  // 어느 트랙을 바꿔 볼지. 고르기 전에는 2트랙(없으면 1트랙)이다.
  const [picked, setPicked] = useState<Slot | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [result, setResult] = useState<SimulateResult | null>(null);
  const cancelled = useRef(false);

  const simulate = useMutation({
    mutationFn: async (body: { type: string; track1: string; track2: string | null }) => {
      // 계산은 금방 끝나지만, 무엇을 하는지 읽을 시간을 준다
      const [value] = await Promise.all([roadmapApi.simulate(body), wait(900)]);
      return value;
    },
    onSuccess: (value) => {
      if (!cancelled.current) setResult(value);
    },
  });

  if (error && !data) {
    return (
      <div className="flex flex-1 flex-col">
        <SubHeader title="트랙 바꿔보기" backHref="/roadmap" />
        <div className="px-5 pt-6">
          <Notice tone="danger">{errorMessage(error)}</Notice>
        </div>
      </div>
    );
  }
  if (!data || !data.track1) return <Spinner />;

  if (result) {
    return <TrackChangeResult result={result} onBack={() => setResult(null)} />;
  }

  if (simulate.isPending) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-8 pb-10 text-center">
          <motion.div
            className="flex size-[156px] items-center justify-center"
            animate={{ rotate: 360 }}
            transition={{ duration: 1.6, ease: "linear", repeat: Infinity }}
          >
            <Image src="/sangsangbugi.png" alt="" width={85} height={120} priority />
          </motion.div>
          <h1
            role="status"
            className="mt-[18px] text-[22px] leading-[1.35] font-extrabold tracking-[-0.03em]"
          >
            바꿨을 때를
            <br />
            계산하고 있어요
          </h1>
          <p className="text-muted text-[14.5px] leading-normal">
            들은 과목의 구분을 다시 맞춰보는 중이에요.
          </p>
        </div>
        <div className="flex justify-center px-6 pb-[34px]">
          <button
            type="button"
            onClick={() => {
              cancelled.current = true;
              simulate.reset();
            }}
            className="text-muted min-h-11 text-sm underline"
          >
            취소
          </button>
        </div>
      </div>
    );
  }

  const slot: Slot = picked ?? (data.track2 ? 2 : 1);
  const choose = (next: Slot) => {
    setPicked(next);
    setChosen(null);
  };
  const run = () => {
    if (!chosen || !data.track1) return;
    cancelled.current = false;
    simulate.mutate({
      type: data.type,
      track1: slot === 1 ? chosen : data.track1.id,
      track2: slot === 2 ? chosen : (data.track2?.id ?? null),
    });
  };

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="트랙 바꿔보기" backHref="/roadmap" />
      <div className="flex flex-col gap-2 px-6 pt-1.5">
        <h2 className="text-[26px] leading-[1.35] font-extrabold tracking-[-0.03em]">
          트랙을 바꾸면
          <br />
          어떻게 될까요?
        </h2>
        <p className="text-muted text-[14.5px]">실제로 바뀌지 않아요. 미리 계산만 해봐요.</p>
      </div>
      <section className="flex flex-col gap-2 px-6 pt-[18px]">
        <h3 className="text-muted text-sm font-bold">
          1트랙{slot === 1 && ` · 지금은 ${data.track1.name}`}
        </h3>
        {slot === 1 ? (
          <CandidateList candidates={data.candidates["1"]} chosen={chosen} onChoose={setChosen} />
        ) : (
          <KeepRow unit={data.track1} onChange={() => choose(1)} />
        )}
      </section>
      {data.track2 && (
        <section className="flex flex-col gap-2 px-6 pt-4">
          <h3 className="text-muted text-sm font-bold">
            2트랙{slot === 2 && ` · 지금은 ${data.track2.name}`}
          </h3>
          {slot === 2 ? (
            <>
              <CandidateList
                candidates={data.candidates["2"]}
                chosen={chosen}
                onChoose={setChosen}
              />
              <Pending className="text-primary flex min-h-11 w-full items-center justify-center text-sm font-bold">
                다른 학부 트랙에서 찾기 ›
              </Pending>
            </>
          ) : (
            <KeepRow unit={data.track2} onChange={() => choose(2)} />
          )}
        </section>
      )}
      <p className="bg-surface text-muted mx-6 mt-1.5 rounded-[14px] px-4 py-3 text-[13px] leading-normal">
        트랙 변경은 3~7학기 재학생이 신청할 수 있어요.
      </p>
      {simulate.error && (
        <div className="px-6 pt-3">
          <Notice tone="danger">{errorMessage(simulate.error)}</Notice>
        </div>
      )}
      <div className="mt-auto px-6 pt-[18px] pb-[34px]">
        <Button onClick={run} disabled={!chosen}>
          계산해 보기
        </Button>
      </div>
    </div>
  );
}

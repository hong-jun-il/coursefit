"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import Image from "next/image";
import { useRef, useState } from "react";
import { BottomBar } from "@/components/layout/BottomBar";
import { SubHeader } from "@/components/layout/SubHeader";
import { WideHead } from "@/components/layout/WideHead";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { Button, Notice, Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import type { Unit } from "@/types/onboarding";
import type { SimulateResult } from "@/types/roadmap";
import { roadmapApi } from "./api";
import { TrackChangeResult } from "./components/TrackChangeResult";
import { TrackFinder } from "./components/TrackFinder";
import { TrackSelect, type SelectOption } from "./components/TrackSelect";

type Slot = 1 | 2;
/** 바꿔 보는 트랙: 어느 자리를 무엇으로, 그리고 들은 과목 중 그대로 인정되는 수 */
type Change = { slot: Slot; id: string; name: string; recognized: number };
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 3b 트랙 바꿔보기: 실제로 바꾸지 않고, 바꿨을 때의 졸업요건을 미리 계산한다.
 * 데스크톱에서는 고르는 칸 옆에 결과가 바로 나와서 화면을 오가지 않는다 (시안 8n). 계산하기 전에는 그 자리가 비어 있다.
 * 한 번에 한 트랙만 바꿔 본다. 한쪽을 바꾸면 다른 쪽은 지금 트랙으로 돌아간다 (결과 화면이 바뀐 트랙 하나를 설명한다).
 */
export function TrackChangeScreen() {
  const studentId = useRequireStudent();
  const { data, error } = useQuery({
    queryKey: queryKeys.trackChange,
    queryFn: roadmapApi.trackChange,
    enabled: Boolean(studentId),
    retry: false,
  });
  // 바꿔 보는 트랙 하나. 없으면 둘 다 지금 그대로다.
  const [change, setChange] = useState<Change | null>(null);
  // 펼쳐져 있는 고르는 칸
  const [open, setOpen] = useState<Slot | null>(null);
  const [finding, setFinding] = useState(false);
  const [result, setResult] = useState<SimulateResult | null>(null);
  const cancelled = useRef(false);
  const desktop = useIsDesktop();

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
      <div data-wide className="flex flex-1 flex-col lg:gap-[18px] lg:px-7 lg:pt-6 lg:pb-7">
        <div className="contents lg:hidden">
          <SubHeader title="트랙 바꿔보기" backHref="/roadmap" />
        </div>
        <WideHead backHref="/roadmap" backLabel="내 로드맵" />
        <div className="px-5 pt-6 lg:rounded-[20px] lg:bg-white lg:py-10">
          <LoadError error={error} />
        </div>
      </div>
    );
  }
  if (!data || !data.track1) return <Spinner />;

  if (result && !desktop) {
    return <TrackChangeResult result={result} onBack={() => setResult(null)} />;
  }

  const calculating = (
    <div className="flex flex-1 flex-col lg:min-h-[360px] lg:self-stretch lg:rounded-[20px] lg:bg-white lg:py-10">
      <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-8 pb-10 text-center">
        <motion.div
          className="flex size-[100px] items-center justify-center"
          animate={{ rotate: 360 }}
          transition={{ duration: 1.6, ease: "linear", repeat: Infinity }}
        >
          <Image src="/sangsangbugi.png" alt="" width={54} height={76} priority />
        </motion.div>
        <h1
          role="status"
          className="mt-[18px] text-[22px] leading-[1.35] font-extrabold tracking-[-0.03em]"
        >
          바꿨을 때를
          <br />
          계산하고 있어요
        </h1>
      </div>
      <div className="flex justify-center px-6 pb-4">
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
  if (simulate.isPending && !desktop) return calculating;
  if (finding) {
    return (
      <TrackFinder
        current={change?.slot === 2 ? change.id : (data.track2?.id ?? null)}
        onBack={() => setFinding(false)}
        onPick={(track) => {
          setChange({ slot: 2, ...track });
          setResult(null);
          setFinding(false);
        }}
      />
    );
  }

  const current: Record<Slot, Unit | null> = { 1: data.track1, 2: data.track2 };
  const value = (slot: Slot) =>
    change?.slot === slot ? { id: change.id, name: change.name } : current[slot];
  const other = (slot: Slot): Slot => (slot === 1 ? 2 : 1);

  const options = (slot: Slot): SelectOption[] =>
    data.options.map((option) => {
      const mine = option.id === current[slot]?.id;
      const theirs = option.id === current[other(slot)]?.id;
      return {
        id: option.id,
        name: option.name,
        badge: mine
          ? `지금 ${slot}트랙`
          : theirs
            ? `지금 ${other(slot)}트랙`
            : change?.slot === other(slot) && change.id === option.id
              ? `${other(slot)}트랙에서 고름`
              : undefined,
        // 다른 쪽의 지금 트랙은 고를 수 없다. 두 트랙이 같아지기 때문이다.
        disabled: theirs,
      };
    });

  const select = (slot: Slot, id: string) => {
    const option = data.options.find((o) => o.id === id);
    // 옆에 떠 있는 결과는 고른 트랙과 달라지므로 지운다
    setResult(null);
    if (!option || id === current[slot]?.id) return setChange(null);
    setChange({ slot, id, name: option.name, recognized: option.recognized[slot] });
  };

  const hint = (slot: Slot) => {
    const now = current[slot];
    if (change?.slot === slot && now) {
      const kept =
        change.recognized > 0
          ? `들은 과목 ${change.recognized}개가 그대로 인정돼요.`
          : "그대로 인정되는 과목이 없어요.";
      return `지금은 ${now.name}이에요. ${kept}`;
    }
    return slot === 1
      ? `${data.division} 트랙 중에서 골라요.`
      : "2트랙은 학교 전체 트랙 중에서 고를 수 있어요.";
  };

  const run = () => {
    if (!change || !data.track1) return;
    cancelled.current = false;
    simulate.mutate({
      type: data.type,
      track1: change.slot === 1 ? change.id : data.track1.id,
      track2: change.slot === 2 ? change.id : (data.track2?.id ?? null),
    });
  };
  const slots: Slot[] = data.track2 ? [1, 2] : [1];

  const heading = (
    <div className="flex flex-col gap-2 px-6 pt-1.5 lg:gap-1 lg:p-0">
      <h2 className="text-[26px] leading-[1.35] font-extrabold tracking-[-0.03em]">
        트랙을 바꾸면
        <br className="lg:hidden" /> 어떻게 될까요?
      </h2>
      <p className="text-muted text-[14.5px]">실제 트랙에는 반영되지 않아요.</p>
    </div>
  );
  const fields = (
    <>
      <div className="flex flex-col gap-[18px] px-6 pt-[22px] lg:p-0">
        {slots.map((slot) => {
          const selected = value(slot);
          if (!selected) return null;
          return (
            <TrackSelect
              key={slot}
              label={`${slot}트랙`}
              value={selected}
              changed={change?.slot === slot}
              options={options(slot)}
              open={open === slot}
              onOpenChange={(next) => setOpen(next ? slot : null)}
              onSelect={(id) => select(slot, id)}
              hint={hint(slot)}
              footer={
                slot === 2 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(null);
                      setFinding(true);
                    }}
                    className="text-primary flex min-h-12 w-full items-center px-3 text-left text-sm font-bold transition-opacity duration-150 active:opacity-60"
                  >
                    다른 학부 트랙에서 찾기 ›
                  </button>
                ) : undefined
              }
            />
          );
        })}
      </div>
      <p className="bg-surface text-muted mx-6 mt-[18px] rounded-[14px] px-4 py-3 text-[13px] leading-normal lg:m-0">
        트랙 변경은 3~7학기 재학생이 신청할 수 있어요.
      </p>
      {simulate.error && (
        <div className="px-6 pt-3 lg:p-0">
          <Notice tone="danger">{errorMessage(simulate.error)}</Notice>
        </div>
      )}
    </>
  );
  const button = (
    <Button onClick={run} disabled={!change || simulate.isPending}>
      계산해 보기
    </Button>
  );

  if (desktop) {
    return (
      <div data-wide className="flex flex-1 flex-col gap-[18px] px-7 pt-6 pb-7">
        <WideHead backHref="/roadmap" backLabel="내 로드맵" />
        {heading}
        <div className="grid grid-cols-[404px_minmax(0,1fr)] items-start gap-4">
          <div className="flex flex-col gap-[18px] rounded-[20px] bg-white p-6">
            {fields}
            {button}
          </div>
          {simulate.isPending ? (
            calculating
          ) : result ? (
            <TrackChangeResult embedded result={result} onBack={() => setResult(null)} />
          ) : (
            <div className="flex min-h-[360px] flex-col items-center justify-center gap-[18px] self-stretch rounded-[20px] bg-white px-8 py-10 text-center">
              <Image src="/sangsangbugi.png" alt="" width={54} height={76} />
              <p className="text-[19px] font-extrabold tracking-[-0.02em]">
                바꿔 볼 트랙을 골라 주세요
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="트랙 바꿔보기" backHref="/roadmap" />
      {heading}
      {fields}
      <BottomBar>{button}</BottomBar>
    </div>
  );
}

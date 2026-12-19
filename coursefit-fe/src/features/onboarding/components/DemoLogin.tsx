"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";
import { BottomSheet, SheetTitle } from "@/components/ui/BottomSheet";
import { lift } from "@/components/ui/lift";
import { queryKeys } from "@/lib/queryKeys";
import { setStudentId } from "@/lib/session";
import type { DemoPersona } from "@/types/onboarding";
import { cn } from "@/utils/cn";
import { onboardingApi } from "../api";

/** 가상 학생들. 학년과 소속, 그 학생이 보게 되는 것을 적는다. */
const PERSONAS: { id: DemoPersona; stage: string; title: string; description: string }[] = [
  {
    id: "freshman_social",
    stage: "새내기",
    title: "사회과학부",
    description: "하고 싶은 일로 트랙 찾기",
  },
  {
    id: "freshman_open",
    stage: "새내기",
    title: "상상력인재학부",
    description: "학교 전체에서 1트랙 고르기",
  },
  { id: "freshman_major", stage: "새내기", title: "동양화전공", description: "트랙이 없는 전공" },
  {
    id: "first",
    stage: "1학년 수료",
    title: "컴퓨터공학부",
    description: "들은 과목으로 트랙 추천",
  },
  {
    id: "first_design",
    stage: "1학년 수료",
    title: "ICT디자인학부",
    description: "들은 과목으로 트랙 추천",
  },
  {
    id: "third",
    stage: "3학년",
    title: "컴퓨터공학부",
    description: "모바일소프트웨어트랙 × 빅데이터트랙",
  },
  {
    id: "third_social",
    stage: "3학년",
    title: "사회과학부",
    description: "기업경영트랙 × 패션마케팅트랙",
  },
];

/** 창 안에서 묶어 보여줄 순서 */
const STAGES = ["새내기", "1학년 수료", "3학년"];

/**
 * 로그인 화면 아래의 "데모로 둘러보기" 버튼. 서버가 데모를 켰을 때만 보인다.
 * 가상 학생이 많아 화면에 늘어놓지 않고, 누르면 뜨는 창에서 학년별로 묶어 고른다 (2026-12-19).
 * 심사위원처럼 종정시 계정이 없는 사람은 이것으로만 들어오므로, 작은 글자가 아니라 버튼으로 둔다.
 */
export function DemoLogin({ disabled }: { disabled?: boolean }) {
  const router = useRouter();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data } = useQuery({
    queryKey: queryKeys.demoAvailable,
    queryFn: onboardingApi.demoAvailable,
    staleTime: Infinity,
  });
  const start = useMutation({
    mutationFn: onboardingApi.demo,
    onSuccess: async ({ session, state }) => {
      // 앞서 들어왔던 학생의 화면이 잠깐 보이지 않게 캐시를 비우고 시작한다
      client.clear();
      setStudentId(session);
      client.setQueryData(queryKeys.flowState, state);
      if (state.current) {
        client.setQueryData(queryKeys.step(state.current), await onboardingApi.step(state.current));
      }
      // 떠난 화면은 숨긴 채 남으므로, 돌아왔을 때 창이 열려 있지 않게 닫고 간다
      setOpen(false);
      router.push(state.completed ? "/home" : "/onboarding/flow");
    },
  });

  if (!data?.enabled) return null;
  return (
    <>
      <Button
        variant="secondary"
        disabled={disabled}
        aria-haspopup="dialog"
        onClick={() => {
          start.reset();
          setOpen(true);
        }}
      >
        데모로 둘러보기
      </Button>
      <AnimatePresence>
        {open && (
          <BottomSheet key="demo" label="데모로 둘러보기" wide onClose={() => setOpen(false)}>
            <SheetTitle>데모로 둘러보기</SheetTitle>
            <div className="-mx-5 flex max-h-[70dvh] flex-col gap-1 overflow-y-auto overscroll-contain px-5">
              {STAGES.map((stage) => (
                <section key={stage} className="flex flex-col gap-2 pt-2.5">
                  <h3 className="text-muted text-[13.5px] font-bold">{stage}</h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    {PERSONAS.filter((p) => p.stage === stage).map((p) => {
                      const pending = start.isPending && start.variables === p.id;
                      return (
                        <motion.button
                          key={p.id}
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          transition={{ duration: 0.15 }}
                          disabled={start.isPending}
                          onClick={() => start.mutate(p.id)}
                          className={cn(
                            "border-line flex flex-col gap-1 rounded-2xl border-[1.5px] bg-white px-4 py-3.5 text-left disabled:opacity-60",
                            lift,
                            "hover:border-line-strong",
                          )}
                        >
                          <span className="text-ink text-[15px] font-bold">
                            {pending ? "들어가는 중…" : p.title}
                          </span>
                          <span className="text-hint text-[12.5px] leading-snug break-keep">
                            {p.description}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
            {start.isError && (
              <p role="alert" className="text-danger text-[13px]">
                데모를 열지 못했어요. 잠시 뒤에 다시 시도해 주세요.
              </p>
            )}
          </BottomSheet>
        )}
      </AnimatePresence>
    </>
  );
}

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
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

/** 로그인 화면 아래의 "데모로 둘러보기". 서버가 데모를 켰을 때만 보인다. */
export function DemoLogin({ disabled }: { disabled?: boolean }) {
  const router = useRouter();
  const client = useQueryClient();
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
      router.push(state.completed ? "/home" : "/onboarding/flow");
    },
  });

  if (!data?.enabled) return null;
  return (
    <section aria-label="데모로 둘러보기" className="flex flex-col gap-3 pt-2">
      <div className="text-hint flex items-center gap-3 text-[13px]">
        <span aria-hidden className="bg-line h-px flex-1" />
        또는 데모로 둘러보기
        <span aria-hidden className="bg-line h-px flex-1" />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {PERSONAS.map((p) => {
          const pending = start.isPending && start.variables === p.id;
          return (
            <motion.button
              key={p.id}
              type="button"
              whileTap={{ scale: 0.96 }}
              transition={{ duration: 0.15 }}
              disabled={disabled || start.isPending}
              onClick={() => start.mutate(p.id)}
              className={cn(
                "border-line flex flex-col gap-1 rounded-2xl border-[1.5px] bg-white px-4 py-3.5 text-left disabled:opacity-60",
                lift,
                "hover:border-line-strong",
              )}
            >
              <span className="text-primary-strong text-xs font-bold">{p.stage}</span>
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
      {start.isError && (
        <p role="alert" className="text-danger text-[13px]">
          데모를 열지 못했어요. 잠시 뒤에 다시 시도해 주세요.
        </p>
      )}
    </section>
  );
}

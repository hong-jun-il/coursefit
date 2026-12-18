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

const PERSONAS: { id: DemoPersona; title: string; description: string }[] = [
  { id: "first", title: "1학년으로 체험", description: "흥미 탐색 · 트랙 고르기" },
  { id: "third", title: "3학년으로 체험", description: "로드맵 · 졸업요건 · 선배 비교" },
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
              <span className="text-ink text-[15px] font-bold">
                {pending ? "들어가는 중…" : p.title}
              </span>
              <span className="text-hint text-[12.5px] leading-snug">{p.description}</span>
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

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { clearStudentId } from "@/lib/session";
import { useChatStore } from "@/stores/chatStore";
import { useRoadmapStore } from "@/stores/roadmapStore";
import { useSeniorsTabStore } from "@/stores/seniorsTabStore";

/** 이 기기에 남은 것을 비우고 로그인 화면으로 가는 함수. 로그아웃과 탈퇴, 로그인이 풀렸을 때 쓴다. */
export function useSignOut(): () => void {
  const client = useQueryClient();
  const router = useRouter();
  return () => {
    clearStudentId();
    // 캐시 키에 학번이 없어서, 비우지 않으면 다음에 로그인한 학생에게 앞사람의 화면이 잠깐 보인다
    client.clear();
    useRoadmapStore.getState().reset();
    useSeniorsTabStore.getState().reset();
    useChatStore.getState().reset();
    router.replace("/onboarding");
  };
}

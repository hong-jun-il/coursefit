"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Notice, Spinner } from "@/components/ui";
import { useStudentId } from "@/hooks/useStudentId";
import { ApiError, errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { clearStudentId } from "@/lib/session";
import { homeApi } from "./api";
import { NoticesCard } from "./components/NoticesCard";
import { ProgramsCard } from "./components/ProgramsCard";
import { ProfileHeader } from "./components/ProfileHeader";
import { RequirementCard } from "./components/RequirementCard";
import { RoadmapCard } from "./components/RoadmapCard";

/** 6b 홈: "나 잘 가고 있어?"에 답한다. 졸업요건 진행 현황과 로드맵 달성률. */
export function HomeScreen() {
  const router = useRouter();
  const studentId = useStudentId();
  const { data, error } = useQuery({
    queryKey: queryKeys.home,
    queryFn: homeApi.view,
    enabled: Boolean(studentId),
    retry: false,
  });
  const status = error instanceof ApiError ? error.status : null;

  useEffect(() => {
    if (studentId === null) router.replace("/onboarding");
    else if (status === 401) {
      clearStudentId();
      router.replace("/onboarding");
    } else if (status === 409) router.replace("/onboarding/flow"); // 온보딩을 아직 마치지 않았다
  }, [studentId, status, router]);

  if (error && status !== 401 && status !== 409) {
    return (
      <div className="px-6 pt-16">
        <Notice tone="danger">{errorMessage(error)}</Notice>
      </div>
    );
  }
  if (!data) return <Spinner />;

  return (
    <div className="bg-surface flex flex-1 flex-col sm:rounded-t-[20px]">
      <ProfileHeader student={data.student} />
      <div className="flex flex-col gap-2.5 px-4 pt-3 pb-4">
        <RequirementCard requirements={data.requirements} breakdown={data.breakdown} />
        <RoadmapCard roadmap={data.roadmap} />
        {data.alert && (
          <section className="bg-warn-soft text-warn flex flex-col gap-[3px] rounded-[20px] px-5 py-4">
            <h2 className="text-[15px] font-bold">{data.alert.title}</h2>
            <p className="text-[13px]">{data.alert.body}</p>
          </section>
        )}
        <NoticesCard />
        <ProgramsCard />
      </div>
    </div>
  );
}

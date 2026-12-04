"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Notice } from "@/components/ui";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { ApiError, errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { roadmapApi } from "./api";
import { ExploreRoadmapView } from "./components/ExploreRoadmapView";
import { MainRoadmapView } from "./components/MainRoadmapView";
import { RoadmapSkeleton } from "./components/RoadmapSkeleton";

/** 로드맵 탭. 트랙이 정해진 학생은 확정 로드맵을, 아직 고르는 중인 학생은 탐색 로드맵을 본다. */
export function RoadmapScreen() {
  const router = useRouter();
  const studentId = useRequireStudent();
  const { data, error } = useQuery({
    queryKey: queryKeys.roadmap,
    queryFn: roadmapApi.view,
    enabled: Boolean(studentId),
    retry: false,
  });
  const status = error instanceof ApiError ? error.status : null;
  // 데이터를 기다렸다가 그릴 때만 등장 효과를 튼다
  const [intro] = useState(!data);

  useEffect(() => {
    if (status === 401) router.replace("/onboarding");
    else if (status === 409) router.replace("/onboarding/flow"); // 온보딩을 아직 마치지 않았다
  }, [status, router]);

  if (error && status !== 401 && status !== 409) {
    return (
      <div className="px-6 pt-16">
        <Notice tone="danger">{errorMessage(error)}</Notice>
      </div>
    );
  }
  if (!data) return <RoadmapSkeleton />;
  return data.kind === "main" ? (
    <MainRoadmapView data={data} intro={intro} />
  ) : (
    <ExploreRoadmapView data={data} intro={intro} />
  );
}

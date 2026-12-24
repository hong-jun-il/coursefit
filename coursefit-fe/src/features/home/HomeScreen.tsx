"use client";

import { useQuery } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Intro, Rise } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { useCommunityMe } from "@/features/community/components/Nickname";
import { ProfilePhotoSheet } from "@/features/community/components/ProfilePhoto";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useStudentId } from "@/hooks/useStudentId";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { clearStudentId } from "@/lib/session";
import { homeApi } from "./api";
import { ExploreCard } from "./components/ExploreCard";
import { HomeSkeleton } from "./components/HomeSkeleton";
import { NoticesCard } from "./components/NoticesCard";
import { ProfileHeader } from "./components/ProfileHeader";
import { ProgramsCard } from "./components/ProgramsCard";
import { RequirementBoard } from "./components/RequirementBoard";
import { RequirementCard } from "./components/RequirementCard";
import { RoadCard } from "./components/RoadCard";
import { RoadHero } from "./components/RoadHero";
import { SystemSheet, SystemsCard } from "./components/SystemsCard";
import type { AcademicSystem } from "./systems";

/** 2a · 2b 홈: "나 잘 가고 있어?"에 답한다. 졸업요건 진행 현황과 로드맵 달성률. */
export function HomeScreen() {
  const router = useRouter();
  const studentId = useStudentId();
  const { data, error } = useQuery({
    queryKey: queryKeys.home,
    queryFn: homeApi.view,
    enabled: Boolean(studentId),
    retry: false,
  });
  // 프로필 사진. 커뮤니티에서 올린 것을 홈에도 보여준다. 기다리는 동안은 상상부기다
  const community = useCommunityMe();
  const [picking, setPicking] = useState(false);
  // 열어 둔 학사제도 설명 시트
  const [system, setSystem] = useState<AcademicSystem | null>(null);
  const status = error instanceof ApiError ? error.status : null;
  // 데이터를 기다렸다가 그릴 때만 등장 효과를 튼다. 받아 둔 데이터로 바로 그릴 때는 틀지 않는다.
  const [intro] = useState(!data);
  // 데스크톱에서는 길과 졸업요건을 다른 모양으로 그린다 (시안 8a)
  const desktop = useIsDesktop();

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
        <LoadError error={error} />
      </div>
    );
  }
  if (!data) return <HomeSkeleton />;

  return (
    <div data-wide className="bg-surface flex flex-1 flex-col sm:rounded-t-[20px]">
      {/* 데스크톱에서는 이름이 왼쪽 메뉴에 있다 */}
      <div className="lg:hidden">
        <ProfileHeader
          student={data.student}
          avatar={community.data?.avatar_url ?? null}
          nickname={community.data?.nickname ?? null}
          onAvatar={() => community.data && setPicking(true)}
        />
      </div>
      {/*
        휴대폰에서는 한 줄로 쌓는다 (order로 순서를 정한다). 데스크톱에서는 길과 졸업요건을 시안 8a의 모양으로 바꾸고,
        1280px부터 두 기둥으로 나눈다: 왼쪽에 길·졸업요건·학사제도, 오른쪽에 안내·비교과·공지사항.
      */}
      <Intro
        play={intro}
        className="flex flex-col gap-2.5 px-4 pt-3 pb-4 lg:gap-4 lg:px-7 lg:pt-6 lg:pb-7 xl:grid xl:grid-cols-[minmax(0,800fr)_minmax(300px,360fr)] xl:items-start"
      >
        <div className="contents xl:flex xl:flex-col xl:gap-4">
          {desktop ? (
            <Rise className="order-1">
              <RoadHero
                student={data.student}
                roadmap={data.roadmap.kind === "main" ? data.roadmap : null}
              />
            </Rise>
          ) : (
            data.roadmap.kind === "main" && (
              <Rise className="order-1">
                <RoadCard roadmap={data.roadmap} />
              </Rise>
            )
          )}
          <Rise className="order-2">
            {desktop ? (
              <RequirementBoard requirements={data.requirements} breakdown={data.breakdown} />
            ) : (
              <RequirementCard requirements={data.requirements} breakdown={data.breakdown} />
            )}
          </Rise>
          <Rise className="order-5">
            <SystemsCard onOpen={setSystem} />
          </Rise>
        </div>
        <div className="contents xl:flex xl:flex-col xl:gap-4">
          {data.roadmap.kind === "explore" && (
            <Rise className="order-3">
              <ExploreCard roadmap={data.roadmap} />
            </Rise>
          )}
          {data.alert && (
            <Rise className="order-4">
              <section className="bg-warn-soft text-warn flex items-center gap-3 rounded-[20px] px-5 py-4">
                <div className="flex flex-1 flex-col gap-[3px]">
                  <h2 className="text-[15px] font-bold">{data.alert.title}</h2>
                  <p className="text-[13px] wrap-anywhere break-keep">{data.alert.body}</p>
                </div>
                {data.alert.action && (
                  <Link
                    href={data.alert.action.href}
                    className="press flex h-11 flex-none items-center rounded-xl bg-white px-3.5 text-sm font-bold"
                  >
                    {data.alert.action.label}
                  </Link>
                )}
              </section>
            </Rise>
          )}
          <Rise className="order-6">
            <ProgramsCard wide={desktop} />
          </Rise>
          <Rise className="order-7">
            <NoticesCard wide={desktop} />
          </Rise>
        </div>
      </Intro>
      <AnimatePresence>
        {picking && community.data && (
          <ProfilePhotoSheet me={community.data} onClose={() => setPicking(false)} />
        )}
        {system && <SystemSheet key={system.id} system={system} onClose={() => setSystem(null)} />}
      </AnimatePresence>
    </div>
  );
}

"use client";

import { useQuery } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Intro, Notice, Rise } from "@/components/ui";
import { useCommunityMe } from "@/features/community/components/Nickname";
import { ProfilePhotoSheet } from "@/features/community/components/ProfilePhoto";
import { useStudentId } from "@/hooks/useStudentId";
import { ApiError, errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { clearStudentId } from "@/lib/session";
import { homeApi } from "./api";
import { HomeSkeleton } from "./components/HomeSkeleton";
import { NoticesCard } from "./components/NoticesCard";
import { ProgramsCard } from "./components/ProgramsCard";
import { ProfileHeader } from "./components/ProfileHeader";
import { RequirementCard } from "./components/RequirementCard";
import { RoadmapCard } from "./components/RoadmapCard";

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
  const status = error instanceof ApiError ? error.status : null;
  // 데이터를 기다렸다가 그릴 때만 등장 효과를 튼다. 받아 둔 데이터로 바로 그릴 때는 틀지 않는다.
  const [intro] = useState(!data);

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
  if (!data) return <HomeSkeleton />;

  return (
    <div className="bg-surface flex flex-1 flex-col sm:rounded-t-[20px]">
      <ProfileHeader
        student={data.student}
        avatar={community.data?.avatar_url ?? null}
        nickname={community.data?.nickname ?? null}
        onAvatar={() => community.data && setPicking(true)}
      />
      <Intro play={intro} className="flex flex-col gap-2.5 px-4 pt-3 pb-4">
        <Rise>
          <RequirementCard requirements={data.requirements} breakdown={data.breakdown} />
        </Rise>
        <Rise>
          <RoadmapCard roadmap={data.roadmap} />
        </Rise>
        {data.alert && (
          <Rise>
            <section className="bg-warn-soft text-warn flex items-center gap-3 rounded-[20px] px-5 py-4">
              <div className="flex flex-1 flex-col gap-[3px]">
                <h2 className="text-[15px] font-bold">{data.alert.title}</h2>
                <p className="text-[13px]">{data.alert.body}</p>
              </div>
              {data.alert.action && (
                <Link
                  href={data.alert.action.href}
                  className="flex h-11 flex-none items-center rounded-xl bg-white px-3.5 text-sm font-bold transition-opacity duration-150 active:opacity-60"
                >
                  {data.alert.action.label}
                </Link>
              )}
            </section>
          </Rise>
        )}
        <Rise>
          <ProgramsCard />
        </Rise>
        <Rise>
          <NoticesCard />
        </Rise>
      </Intro>
      <AnimatePresence>
        {picking && community.data && (
          <ProfilePhotoSheet me={community.data} onClose={() => setPicking(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}

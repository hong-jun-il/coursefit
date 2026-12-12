"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Intro, Notice, Rise } from "@/components/ui";
import { NicknameSheet, useCommunityMe } from "@/features/community/components/Nickname";
import { AvatarButton, ProfilePhotoSheet } from "@/features/community/components/ProfilePhoto";
import { useMe } from "@/hooks/useMe";
import { errorMessage } from "@/lib/api";
import { clearStudentId } from "@/lib/session";
import { toastSoon } from "@/stores/toastStore";
import { useRoadmapStore } from "@/stores/roadmapStore";
import { useSeniorsTabStore } from "@/stores/seniorsTabStore";
import type { StudentBrief } from "@/types/onboarding";
import { shortUnitName } from "@/utils/korean";
import { myApi } from "./api";
import { ActionRow, LinkRow, SettingsCard, SoonRow, ValueRow } from "./components/SettingsCard";

/** 맨 위: 프로필 사진, 이름, 소속·학기·주야, 트랙. 사진을 누르면 바꿀 수 있다. */
function Profile({
  student,
  avatar,
  onAvatar,
}: {
  student: StudentBrief;
  /** 커뮤니티에 올린 프로필 사진. 비어 있으면 상상부기다 */
  avatar: string | null;
  onAvatar: () => void;
}) {
  const { track1, track2 } = student.program;
  const tracks = [track1, track2].filter((t) => t !== null);
  return (
    <header className="flex flex-col gap-3.5 bg-white px-6 pt-3.5 pb-1 sm:rounded-t-[20px]">
      <h1 className="text-[22px] font-extrabold tracking-[-0.03em]">MY</h1>
      <div className="flex items-center gap-3">
        <AvatarButton size={52} src={avatar} onClick={onAvatar} />
        <div className="flex flex-col gap-[3px]">
          <p className="text-[19px] font-extrabold tracking-[-0.02em]">{student.name}님</p>
          <p className="text-muted text-[13.5px]">
            {student.admission_unit.name} · {student.year}학년 {student.term}학기 ·{" "}
            {student.day_night}
          </p>
        </div>
      </div>
      {tracks.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {tracks.map((track, i) => (
            <li
              key={track.id}
              className="bg-primary-soft text-primary-strong rounded-lg px-[9px] py-[5px] text-[12.5px] font-bold"
            >
              {tracks.length > 1 ? `${i + 1}트랙 ` : ""}
              {shortUnitName(track.name)}
            </li>
          ))}
        </ul>
      )}
      <Reload />
    </header>
  );
}

/** 학사 정보를 다시 불러오는 줄. 종정시 연동이 아직 없어서 누르면 준비 중이라는 토스트를 띄운다. */
function Reload() {
  return (
    <div className="border-surface-2 flex flex-col border-t">
      <button
        type="button"
        onClick={toastSoon}
        className="flex min-h-[52px] items-center gap-2.5 text-left transition-opacity duration-150 active:opacity-60"
      >
        <span className="flex-1 text-[15px] font-semibold">학사 정보 다시 불러오기</span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="stroke-primary-strong"
        >
          <path d="M20 12a8 8 0 1 1-2.6-5.9" />
          <path d="M20 4v5h-5" />
        </svg>
      </button>
      <p className="text-muted pb-3 text-[12.5px] leading-normal">
        정보가 다르면 종정시에서 확인한 뒤 다시 불러와 주세요.
      </p>
    </div>
  );
}

function MySkeleton() {
  return (
    <div
      role="status"
      aria-label="불러오는 중이에요"
      className="bg-surface flex flex-1 animate-pulse flex-col motion-reduce:animate-none sm:rounded-t-[20px]"
    >
      <div className="flex flex-col gap-3.5 bg-white px-6 pt-3.5 pb-4 sm:rounded-t-[20px]">
        <div className="bg-surface-2 h-8 w-12 rounded-lg" />
        <div className="flex items-center gap-3">
          <div className="bg-surface-2 size-[52px] rounded-full" />
          <div className="flex flex-col gap-1.5">
            <div className="bg-surface-2 h-6 w-24 rounded-md" />
            <div className="bg-surface-2 h-4 w-48 rounded-md" />
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2.5 px-4 pt-3">
        <div className="h-[150px] rounded-[20px] bg-white" />
        <div className="h-[96px] rounded-[20px] bg-white" />
      </div>
    </div>
  );
}

/** 7a MY: 내 정보와 계정 설정. */
export function MyScreen() {
  const router = useRouter();
  const client = useQueryClient();
  const { data, error } = useMe();
  const community = useCommunityMe();
  const [renaming, setRenaming] = useState(false);
  const [picking, setPicking] = useState(false);
  // 데이터를 기다렸다가 그릴 때만 등장 효과를 튼다
  const [intro] = useState(!data);

  const logout = () => {
    // 세션 값을 지우기 전에 보내야 서버가 누구인지 안다. 실패해도 기한이 지나면 지워진다.
    void myApi.logout().catch(() => {});
    clearStudentId();
    // 캐시 키에 학번이 없어서, 비우지 않으면 다음에 로그인한 학생에게 앞사람의 화면이 잠깐 보인다
    client.clear();
    useRoadmapStore.getState().reset();
    useSeniorsTabStore.getState().reset();
    router.replace("/onboarding");
  };

  if (error && !data) {
    return (
      <div className="px-6 pt-16">
        <Notice tone="danger">{errorMessage(error)}</Notice>
      </div>
    );
  }
  if (!data) return <MySkeleton />;

  return (
    <div className="bg-surface flex flex-1 flex-col sm:rounded-t-[20px]">
      <Profile
        student={data.student}
        avatar={community.data?.avatar_url ?? null}
        onAvatar={() => community.data && setPicking(true)}
      />
      <Intro play={intro} className="flex flex-col gap-2.5 px-4 pt-3 pb-4">
        <Rise>
          <SettingsCard title="알림">
            <SoonRow
              label="알림 받기"
              detail="수강신청 기간, 마감 임박 같은 주요 소식"
              trailing="switch"
            />
            <SoonRow label="야간에는 받지 않기" detail="21:00 ~ 08:00" trailing="switch" />
          </SettingsCard>
        </Rise>
        <Rise>
          {/* 닉네임은 실명과 섞이지 않게 맨 위 프로필이 아닌 이 칸에 따로 둔다 */}
          <SettingsCard title="커뮤니티">
            <ActionRow
              label="닉네임"
              value={community.data?.nickname ?? ""}
              onClick={() => community.data && setRenaming(true)}
            />
            <LinkRow href="/community/mine" label="내 글" />
          </SettingsCard>
        </Rise>
        <Rise>
          <SettingsCard title="친구">
            <SoonRow label="친구 목록" trailing="chevron" />
            <SoonRow label="받은 친구 요청" trailing="chevron" />
          </SettingsCard>
        </Rise>
        <Rise>
          <SettingsCard title="계정">
            <LinkRow href="/my/consent" label="수집·이용 동의 내역" />
            <ActionRow label="로그아웃" onClick={logout} />
            <SoonRow label="탈퇴하기" aside="데이터를 바로 삭제해요" danger />
          </SettingsCard>
        </Rise>
        <Rise>
          <SettingsCard title="앱 정보">
            <SoonRow label="공지 · 문의" trailing="chevron" />
            <SoonRow label="이용약관" trailing="chevron" />
            <SoonRow label="개인정보 처리방침" trailing="chevron" />
            <ValueRow label="버전" value={process.env.NEXT_PUBLIC_APP_VERSION ?? ""} />
          </SettingsCard>
        </Rise>
      </Intro>
      <AnimatePresence>
        {renaming && community.data && (
          <NicknameSheet key="nickname" me={community.data} onClose={() => setRenaming(false)} />
        )}
        {picking && community.data && (
          <ProfilePhotoSheet key="photo" me={community.data} onClose={() => setPicking(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}

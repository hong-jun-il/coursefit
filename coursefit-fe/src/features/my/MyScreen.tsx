"use client";

import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { CountBadge, Intro, Rise } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { NicknameSheet, useCommunityMe } from "@/features/community/components/Nickname";
import { AvatarButton, ProfilePhotoSheet } from "@/features/community/components/ProfilePhoto";
import { MineList } from "@/features/community/components/MineList";
import { useChatMe } from "@/hooks/useChatMe";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useMe } from "@/hooks/useMe";
import type { StudentBrief } from "@/types/onboarding";
import { shortUnitName } from "@/utils/korean";
import { myApi } from "./api";
import { LeaveDialog } from "./components/LeaveDialog";
import { ActionRow, LinkRow, SettingsCard, ValueRow } from "./components/SettingsCard";
import { useSignOut } from "./useSignOut";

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
    </header>
  );
}

/** 데스크톱의 내 정보 카드 (시안 8h): 길 그림 위에 사진을 걸치고, 이름과 소속, 트랙을 줄마다 적는다. */
function ProfileCard({
  student,
  avatar,
  onAvatar,
}: {
  student: StudentBrief;
  avatar: string | null;
  onAvatar: () => void;
}) {
  const { track1, track2 } = student.program;
  const tracks = [track1, track2].filter((t) => t !== null);
  return (
    <header className="overflow-hidden rounded-[20px] bg-white">
      <div className="bg-road-sky relative h-28">
        <svg
          viewBox="0 0 336 112"
          fill="none"
          aria-hidden="true"
          preserveAspectRatio="xMidYMax slice"
          className="absolute inset-0 size-full"
        >
          <path d="M0 112V66C60 88 110 78 168 56S280 26 336 44V112Z" className="fill-road-far" />
          <path d="M0 112V92C70 70 130 106 196 86S290 64 336 74V112Z" className="fill-road-near" />
          <path
            d="M96 124C150 122 168 92 214 84S262 60 296 34"
            strokeWidth="17"
            strokeLinecap="round"
            className="stroke-white"
          />
          <path
            d="M96 124C150 122 168 92 214 84S236 72 250 66"
            strokeWidth="17"
            strokeLinecap="round"
            className="stroke-primary"
          />
          <path
            d="M96 124C150 122 168 92 214 84S262 60 296 34"
            strokeWidth="2"
            strokeDasharray="6 8"
            className="stroke-white/70"
          />
          <path
            d="M296 32V12"
            strokeWidth="3.5"
            strokeLinecap="round"
            className="stroke-primary-strong"
          />
          <path d="M296 11l19 7.5-19 8z" className="fill-road-flag" />
        </svg>
      </div>
      <div className="relative -mt-[46px] flex flex-col px-[22px] pb-[22px]">
        <span className="self-start rounded-full border-[5px] border-white bg-white">
          <AvatarButton size={86} src={avatar} onClick={onAvatar} />
        </span>
        <div className="flex flex-col gap-[3px] pt-2 pb-4">
          <h1 className="text-[25px] font-extrabold tracking-[-0.03em]">{student.name}님</h1>
          <p className="text-muted text-[14.5px] font-medium">
            {student.admission_unit.name} · {student.year}학년 {student.term}학기 ·{" "}
            {student.day_night}
          </p>
        </div>
        {tracks.length > 0 && (
          <ul className="flex flex-col">
            {tracks.map((track, i) => (
              <li
                key={track.id}
                className="border-surface-2 flex items-center gap-3 border-t py-[11px]"
              >
                <span className="text-muted w-10 flex-none text-[13.5px] font-bold">
                  {tracks.length > 1 ? `${i + 1}트랙` : "트랙"}
                </span>
                <span className="min-w-0 text-[15px] font-bold break-keep">{track.name}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </header>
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
  const { data, error } = useMe();
  const community = useCommunityMe();
  const unread = useChatMe()?.unread ?? 0;
  const [renaming, setRenaming] = useState(false);
  const [picking, setPicking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // 데이터를 기다렸다가 그릴 때만 등장 효과를 튼다
  const [intro] = useState(!data);

  const desktop = useIsDesktop();
  const signOut = useSignOut();
  const logout = () => {
    // 세션 값을 지우기 전에 보내야 서버가 누구인지 안다. 실패해도 기한이 지나면 지워진다.
    void myApi.logout().catch(() => {});
    signOut();
  };

  if (error && !data) {
    return (
      <div className="px-6 pt-16">
        <LoadError error={error} />
      </div>
    );
  }
  if (!data) return <MySkeleton />;

  const account = (
    <SettingsCard title="계정">
      <LinkRow href="/my/consent" label="수집·이용 동의 내역" />
      <ActionRow label="로그아웃" onClick={logout} />
      <ActionRow
        label="탈퇴하기"
        aside="데이터를 바로 삭제해요"
        danger
        onClick={() => setLeaving(true)}
      />
    </SettingsCard>
  );
  const about = (
    <SettingsCard title="앱 정보">
      <ValueRow label="버전" value={process.env.NEXT_PUBLIC_APP_VERSION ?? ""} />
    </SettingsCard>
  );
  const avatar = community.data?.avatar_url ?? null;
  const onAvatar = () => community.data && setPicking(true);
  return (
    <div
      data-wide
      className="bg-surface flex flex-1 flex-col sm:rounded-t-[20px] lg:bg-transparent lg:px-7 lg:pt-6 lg:pb-7"
    >
      {desktop ? (
        // 데스크톱에서는 왼쪽에 내 정보와 계정, 오른쪽에 커뮤니티의 내 글과 앱 정보를 둔다 (시안 8h)
        <Intro play={intro} className="grid grid-cols-[336px_minmax(0,1fr)] items-start gap-4">
          <div className="flex flex-col gap-4">
            <Rise>
              <ProfileCard student={data.student} avatar={avatar} onAvatar={onAvatar} />
            </Rise>
            <Rise>{account}</Rise>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <Rise>
              <section
                aria-label="커뮤니티"
                className="flex min-h-[360px] flex-col rounded-[20px] bg-white px-[26px] pt-[22px] pb-2"
              >
                <div className="flex min-h-10 items-center gap-3">
                  {community.data && (
                    <span className="flex min-w-0 items-baseline gap-[9px]">
                      <span className="truncate text-[21px] font-extrabold tracking-[-0.02em]">
                        {community.data.nickname}
                      </span>
                      <span className="text-muted flex-none text-sm font-medium">
                        {community.data.author}
                      </span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => community.data && setRenaming(true)}
                    className="press bg-surface ml-auto flex h-10 flex-none items-center rounded-xl px-4 text-sm font-bold"
                  >
                    닉네임 바꾸기
                  </button>
                  <Link
                    href="/my/chats"
                    className="press bg-surface flex h-10 flex-none items-center gap-1.5 rounded-xl px-4 text-sm font-bold"
                  >
                    채팅
                    <CountBadge count={unread} />
                  </Link>
                </div>
                <MineList wide />
              </section>
            </Rise>
            <Rise>{about}</Rise>
          </div>
        </Intro>
      ) : (
        <>
          <Profile student={data.student} avatar={avatar} onAvatar={onAvatar} />
          <Intro play={intro} className="flex flex-col gap-2.5 px-4 pt-3 pb-4">
            <Rise>
              {/* 닉네임은 실명과 섞이지 않게 맨 위 프로필이 아닌 이 칸에 따로 둔다 */}
              <SettingsCard title="커뮤니티">
                <ActionRow
                  label="닉네임"
                  value={community.data?.nickname ?? ""}
                  onClick={() => community.data && setRenaming(true)}
                />
                <LinkRow href="/community/mine" label="내 글" />
                <LinkRow href="/my/chats" label="채팅" unread={unread} />
              </SettingsCard>
            </Rise>
            <Rise>{account}</Rise>
            <Rise>{about}</Rise>
          </Intro>
        </>
      )}
      <AnimatePresence>
        {renaming && community.data && (
          <NicknameSheet key="nickname" me={community.data} onClose={() => setRenaming(false)} />
        )}
        {leaving && <LeaveDialog key="leave" onClose={() => setLeaving(false)} />}
        {picking && community.data && (
          <ProfilePhotoSheet key="photo" me={community.data} onClose={() => setPicking(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}

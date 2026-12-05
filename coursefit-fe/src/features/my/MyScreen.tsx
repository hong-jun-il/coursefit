"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Intro, Notice, Rise } from "@/components/ui";
import { useMe } from "@/hooks/useMe";
import { errorMessage } from "@/lib/api";
import { clearStudentId } from "@/lib/session";
import type { StudentBrief } from "@/types/onboarding";
import { shortUnitName } from "@/utils/korean";
import { myApi } from "./api";
import { ActionRow, LinkRow, SettingsCard, ValueRow } from "./components/SettingsCard";

/** 맨 위: 이름, 소속·학기·주야, 트랙. */
function Profile({ student }: { student: StudentBrief }) {
  const { track1, track2 } = student.program;
  const tracks = [track1, track2].filter((t) => t !== null);
  return (
    <header className="flex flex-col gap-3.5 bg-white px-6 pt-3.5 pb-4 sm:rounded-t-[20px]">
      <h1 className="text-[22px] font-extrabold tracking-[-0.03em]">MY</h1>
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="bg-primary-soft text-primary-strong flex size-[52px] flex-none items-center justify-center rounded-full text-xl font-extrabold"
        >
          {student.name.slice(0, 1)}
        </span>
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

/** 9a MY: 내 정보와 계정 설정. */
export function MyScreen() {
  const router = useRouter();
  const client = useQueryClient();
  const { data, error } = useMe();
  // 데이터를 기다렸다가 그릴 때만 등장 효과를 튼다
  const [intro] = useState(!data);

  const logout = () => {
    // 세션 값을 지우기 전에 보내야 서버가 누구인지 안다. 실패해도 기한이 지나면 지워진다.
    void myApi.logout().catch(() => {});
    clearStudentId();
    // 캐시 키에 학번이 없어서, 비우지 않으면 다음에 로그인한 학생에게 앞사람의 화면이 잠깐 보인다
    client.clear();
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
      <Profile student={data.student} />
      <Intro play={intro} className="flex flex-col gap-2.5 px-4 pt-3 pb-4">
        <Rise>
          <SettingsCard title="계정">
            <LinkRow href="/my/consent" label="수집·이용 동의 내역" />
            <ActionRow label="로그아웃" onClick={logout} />
          </SettingsCard>
        </Rise>
        <Rise>
          <SettingsCard title="앱 정보">
            <ValueRow label="버전" value={process.env.NEXT_PUBLIC_APP_VERSION ?? ""} />
          </SettingsCard>
        </Rise>
      </Intro>
    </div>
  );
}

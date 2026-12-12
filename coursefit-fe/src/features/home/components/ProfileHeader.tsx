import { AvatarButton } from "@/features/community/components/ProfilePhoto";
import type { StudentBrief } from "@/types/onboarding";
import { shortUnitName } from "@/utils/korean";

/** 홈 맨 위: 프로필 사진, 이름과 커뮤니티 닉네임, 소속과 학기, 트랙. 사진을 누르면 바꿀 수 있다. */
export function ProfileHeader({
  student,
  avatar,
  nickname,
  onAvatar,
}: {
  student: StudentBrief;
  /** 올린 프로필 사진. 비어 있으면 상상부기다 */
  avatar: string | null;
  /** 커뮤니티 닉네임. 받기 전에는 비어 있다 */
  nickname: string | null;
  onAvatar: () => void;
}) {
  const { track1, track2 } = student.program;
  const tracks = [track1, track2].filter((t) => t !== null);
  return (
    <header className="flex flex-col gap-3 bg-white px-6 pt-3.5 pb-4 sm:rounded-t-[20px]">
      <div className="flex items-center gap-3">
        <AvatarButton size={44} src={avatar} onClick={onAvatar} />
        <div className="flex min-w-0 flex-col gap-0.5">
          {/* 닉네임은 이름 옆에 작게 둔다. 줄이 늘면 사진과 높이가 어긋난다 */}
          <div className="flex min-w-0 items-baseline gap-1.5">
            <h1 className="flex-none text-xl font-extrabold tracking-[-0.02em]">
              {student.name}님
            </h1>
            {nickname && (
              <span className="text-muted truncate text-[12.5px] font-semibold">{nickname}</span>
            )}
          </div>
          <p className="text-muted text-[13.5px]">
            {student.admission_unit.name} · {student.year}학년 {student.term}학기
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

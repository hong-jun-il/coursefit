import type { StudentBrief } from "@/types/onboarding";
import { shortUnitName } from "@/utils/korean";

/** 홈 맨 위: 이름, 소속과 학기, 트랙. */
export function ProfileHeader({ student }: { student: StudentBrief }) {
  const { track1, track2 } = student.program;
  const tracks = [track1, track2].filter((t) => t !== null);
  return (
    <header className="flex flex-col gap-3 bg-white px-6 pt-3.5 pb-4 sm:rounded-t-[20px]">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="bg-primary-soft text-primary-strong flex size-11 flex-none items-center justify-center rounded-full text-[17px] font-extrabold"
        >
          {student.name.slice(0, 1)}
        </span>
        <div className="flex flex-col gap-0.5">
          <h1 className="text-xl font-extrabold tracking-[-0.02em]">{student.name}님</h1>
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

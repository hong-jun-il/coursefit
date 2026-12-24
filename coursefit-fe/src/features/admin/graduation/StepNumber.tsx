/** 졸업 인증에서 채워야 할 칸의 번호. */
export function StepNumber({ value }: { value: number }) {
  return (
    <span className="bg-primary-soft text-primary-strong flex size-7 flex-none items-center justify-center rounded-full text-[14.5px] font-extrabold tabular-nums">
      {value}
    </span>
  );
}

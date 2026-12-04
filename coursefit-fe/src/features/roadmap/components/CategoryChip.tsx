import { cn } from "@/utils/cn";

/** 이수구분 약칭을 화면에 보여줄 이름으로. */
export const CATEGORY_LABEL: Record<string, string> = {
  전기: "전공기초",
  전필: "전공필수",
  전선: "전공선택",
  일선: "일반선택",
  교필: "교양필수",
  선필교: "선택필수교양",
  일교: "일반교양",
};

const STYLE: Record<string, string> = {
  전공기초: "bg-primary-deep text-white",
  전공필수: "bg-primary text-white",
  전공선택: "bg-primary-soft text-primary-strong",
  일반선택: "bg-warn-soft text-warn",
};

/** 과목의 이수구분 표시. 전공 쪽일수록 진하고, 일반선택은 주의 색이다. */
export function CategoryChip({ category }: { category: string }) {
  const label = CATEGORY_LABEL[category] ?? category;
  return (
    <span
      className={cn(
        "rounded-lg px-2.5 py-[5px] text-[13px] font-bold",
        STYLE[label] ?? "bg-surface text-muted",
      )}
    >
      {label}
    </span>
  );
}

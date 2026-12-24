import type { ReportKind } from "@/types/admin";
import { cn } from "@/utils/cn";

/** 신고 이유. 학생이 신고할 때 고르는 것과 같다 (커뮤니티의 ReportSheet) */
export const REASONS = [
  "광고 · 홍보",
  "욕설 · 비하",
  "개인정보 노출",
  "음란하거나 불쾌한 내용",
  "기타",
];

const TONES: Record<string, string> = {
  "광고 · 홍보": "bg-warn-soft text-warn",
  "욕설 · 비하": "bg-danger-soft text-danger",
  "음란하거나 불쾌한 내용": "bg-danger-soft text-danger",
  "개인정보 노출": "bg-grad-soft text-grad",
};

export function ReasonChip({ reason }: { reason: string }) {
  return (
    <span
      className={cn(
        "flex-none rounded-lg px-2.5 py-[5px] text-[12.5px] font-bold whitespace-nowrap",
        TONES[reason] ?? "bg-surface text-body",
      )}
    >
      {reason}
    </span>
  );
}

export const kindName = (kind: ReportKind) => (kind === "post" ? "글" : "댓글");

"use client";

import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { withEul } from "@/utils/korean";

/** 시간표에서 과목을 빼기 전에 한 번 묻는 창. 칸의 X와 분반 고르기의 쓰레기통이 함께 쓴다. */
export function RemoveDialog({
  name,
  pending,
  onConfirm,
  onClose,
}: {
  /** 뺄 과목의 이름 */
  name: string;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <ConfirmDialog
      title={`${withEul(name)} 뺄까요?`}
      body="시간표에서 이 과목이 빠져요."
      confirmLabel="빼기"
      pending={pending}
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
}

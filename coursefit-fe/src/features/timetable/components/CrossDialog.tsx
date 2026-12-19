"use client";

import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

/**
 * 내 과정과 주야가 다른 분반을 담기 전에 한 번 묻는 창 (시안 5f-1, 8e-3).
 * 장바구니 때는 주·야 교차 신청이 안 되고, 전체 수강신청 날 오후부터 된다.
 */
export function CrossDialog({
  cross,
  pending,
  onConfirm,
  onClose,
}: {
  /** 담으려는 분반의 과정 */
  cross: "야간" | "주간";
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <ConfirmDialog
      tone="primary"
      title={`${cross} 분반이에요`}
      body="장바구니 기간에는 주·야 교차 신청이 안 돼요. 전체 수강신청 날 오후부터 신청할 수 있어요."
      confirmLabel="그래도 담기"
      pending={pending}
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
}

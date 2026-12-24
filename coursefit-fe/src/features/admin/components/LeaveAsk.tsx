"use client";

import { Ask } from "./Modal";

/** 저장하지 않은 것이 있는데 다른 곳으로 가려 할 때 묻는 창. AnimatePresence 안에 둔다. */
export function LeaveAsk({ onLeave, onStay }: { onLeave: () => void; onStay: () => void }) {
  return (
    <Ask
      title="저장하지 않고 나갈까요?"
      confirm="나가기"
      tone="danger"
      cancel="계속 고치기"
      onConfirm={onLeave}
      onClose={onStay}
    />
  );
}

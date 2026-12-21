"use client";

import { AnimatePresence } from "motion/react";
import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLeaveGuard } from "@/hooks/useLeaveGuard";
import { LeaveAsk } from "./LeaveAsk";

type Discard = () => void;
type Gate = {
  /** 고친 것을 버리는 함수를 맡긴다. 고친 것이 없어지면 null을 준다 */
  hold: (discard: Discard | null) => void;
  leave: (go: () => void) => void;
};
const LeaveContext = createContext<Gate | null>(null);

/** 저장하지 않은 것이 있는데 떠나려 하면 묻는다. 관리자 화면 전체를 한 번 감싼다 (AdminFrame). */
export function LeaveGate({ children }: { children: ReactNode }) {
  const held = useRef<Discard | null>(null);
  const [going, setGoing] = useState<{ go: () => void } | null>(null);
  const gate = useMemo<Gate>(
    () => ({
      hold: (discard) => {
        held.current = discard;
      },
      leave: (go) => (held.current ? setGoing({ go }) : go()),
    }),
    [],
  );
  return (
    <LeaveContext value={gate}>
      {children}
      <AnimatePresence>
        {going && (
          <LeaveAsk
            key="leave"
            onLeave={() => {
              setGoing(null);
              held.current?.();
              going.go();
            }}
            onStay={() => setGoing(null)}
          />
        )}
      </AnimatePresence>
    </LeaveContext>
  );
}

function useGate(): Gate {
  const gate = use(LeaveContext);
  if (!gate) throw new Error("LeaveGate 안에서만 쓸 수 있어요.");
  return gate;
}

/** 링크가 아닌 것(탭, 고르는 칸, 로그아웃)으로 떠날 때 부른다. 고친 것이 없으면 묻지 않고 바로 간다. */
export const useLeave = () => useGate().leave;

/**
 * 고치는 화면이 고친 것이 있는지(dirty)와 버리는 방법을 알린다. 메뉴 같은 링크, 뒤로 가기, 창 닫기도 붙잡는다.
 * 돌려준 것은 묻는 창이다. 화면 어딘가에 그려 둔다.
 */
export function useUnsaved(dirty: boolean, discard: Discard): ReactNode {
  const { hold } = useGate();
  const guard = useLeaveGuard({ dirty });
  const latest = useRef(discard);
  useEffect(() => {
    latest.current = discard;
  }, [discard]);
  useEffect(() => {
    if (!dirty) return;
    hold(() => latest.current());
    return () => hold(null);
  }, [dirty, hold]);
  return (
    <AnimatePresence>
      {guard.asking && (
        <LeaveAsk
          key="leave"
          onLeave={() => {
            discard();
            guard.leave();
          }}
          onStay={guard.stay}
        />
      )}
    </AnimatePresence>
  );
}

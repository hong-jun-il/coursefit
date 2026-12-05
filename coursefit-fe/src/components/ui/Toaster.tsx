"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { useToastStore } from "@/stores/toastStore";

/** 토스트가 떠 있는 시간 */
const SHOWN_MS = 2200;

/**
 * 화면 아래에서 올라왔다가 잠시 뒤 사라지는 안내. 앱 전체에 한 번만 둔다 (providers.tsx).
 * 하단 네브바와 시트의 버튼을 가리지 않게 그 위에 띄운다.
 * 앞의 안내가 사라지기 전에 새 안내가 뜨면 같은 자리에 겹치고, 나중에 뜬 것이 위에 온다.
 */
export function Toaster() {
  const message = useToastStore((state) => state.message);
  const id = useToastStore((state) => state.id);
  const hide = useToastStore((state) => state.hide);

  useEffect(() => {
    if (message === null) return;
    const timer = window.setTimeout(hide, SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [message, id, hide]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-50 grid justify-items-center px-5"
    >
      <AnimatePresence>
        {message !== null && (
          <motion.p
            key={id}
            role="status"
            // 번호가 큰(나중에 뜬) 안내가 위에 온다
            style={{ zIndex: id }}
            className="bg-ink col-start-1 row-start-1 max-w-[390px] rounded-[14px] px-4 py-3 text-center text-[14px] font-semibold text-white shadow-[0_8px_24px_rgba(23,25,28,0.24)]"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            {message}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

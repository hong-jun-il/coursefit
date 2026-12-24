"use client";

import { AnimatePresence, motion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useToastStore } from "@/stores/toastStore";
import { cn } from "@/utils/cn";

/** 토스트가 떠 있는 시간. 버튼이 있으면 누를 시간을 더 준다. */
const SHOWN_MS = 2200;
const WITH_ACTION_MS = 4500;
/** 네브바 위에 버튼 줄(BottomBar)이나 댓글·채팅 입력칸이 하나 더 붙어 있는 화면 */
const WITH_BOTTOM_BAR =
  /^\/(roadmap\/(seniors\/(\d+|careers)|publish|track-change)|community\/(new|\d+(\/edit)?)|home\/programs\/\d+|my\/chats\/\d+)$/;

/**
 * 화면 아래에서 올라왔다가 잠시 뒤 사라지는 안내. 앱 전체에 한 번만 둔다 (providers.tsx).
 * 하단 네브바와 시트의 버튼을 가리지 않게 그 위에 띄운다.
 * 앞의 안내가 사라지기 전에 새 안내가 뜨면 같은 자리에 겹치고, 나중에 뜬 것이 위에 온다.
 */
export function Toaster() {
  const message = useToastStore((state) => state.message);
  const action = useToastStore((state) => state.action);
  const id = useToastStore((state) => state.id);
  const hide = useToastStore((state) => state.hide);
  const raised = WITH_BOTTOM_BAR.test(usePathname());

  useEffect(() => {
    if (message === null) return;
    const timer = window.setTimeout(hide, action ? WITH_ACTION_MS : SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [message, action, id, hide]);

  return (
    <div
      data-toaster
      aria-live="polite"
      className={cn(
        "pointer-events-none fixed inset-x-0 z-50 grid justify-items-center px-5 pl-[calc(var(--side,0px)+20px)]",
        raised
          ? "bottom-[calc(172px+env(safe-area-inset-bottom))]"
          : "bottom-[calc(96px+env(safe-area-inset-bottom))]",
      )}
    >
      <AnimatePresence>
        {message !== null && (
          <motion.div
            key={id}
            role="status"
            // 번호가 큰(나중에 뜬) 안내가 위에 온다
            style={{ zIndex: id }}
            className="bg-ink col-start-1 row-start-1 flex max-w-[390px] items-center gap-2.5 rounded-[14px] text-[14px] font-semibold text-white shadow-[0_8px_24px_rgba(23,25,28,0.24)]"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12, transition: { duration: 0.15, ease: "easeOut" } }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            {action ? (
              <>
                <span className="flex-1 py-3 pl-4">{message}</span>
                <button
                  type="button"
                  onClick={() => {
                    hide();
                    action.onClick();
                  }}
                  className="pointer-events-auto flex min-h-11 flex-none items-center pr-4 pl-2.5 text-[13.5px] font-bold underline underline-offset-2"
                >
                  {action.label}
                </button>
              </>
            ) : (
              <p className="px-4 py-3 text-center">{message}</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

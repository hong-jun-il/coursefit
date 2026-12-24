"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { AnimatePresence } from "@/components/ui/motion";
import { cn } from "@/utils/cn";

/**
 * 누른 단추 바로 아래에 뜨는 작은 창. 바깥을 누르거나 Esc를 누르면 닫힌다.
 * 부모에 relative를 주고, 여닫는 단추 옆에 둔다.
 */
export function Popup({
  open,
  onClose,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** 자리와 너비 */
  className?: string;
  children: ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="popup"
          exit={{ opacity: 0, transition: { duration: 0.1 } }}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.stopPropagation(); // 뒤에 있는 창까지 닫히지 않게 한다
            onClose();
          }}
        >
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={onClose}
            className="fixed inset-0 z-20 cursor-default"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className={cn(
              "absolute top-full z-30 mt-1.5 origin-top rounded-[14px] bg-white shadow-[0_0_0_1px_var(--color-line),0_16px_40px_rgba(3,46,110,0.2)]",
              className,
            )}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useSheet } from "@/hooks/useSheet";
import { cn } from "@/utils/cn";
import { BackIcon } from "./icons";

/**
 * 아래에서 올라오는 시트. AnimatePresence 안에 두면 닫힐 때 내려간다.
 * 데스크톱에서는 화면 가운데의 창으로 뜨고, 아래에서 올라오지 않고 제자리에서 나타난다.
 * 한 시트 안에서 다음 단계로 넘어갈 때는 시트를 새로 띄우지 않고 view만 바꾼다. 내용이 바뀌고 높이가 따라 움직인다.
 */
export function BottomSheet({
  label,
  view = "only",
  onClose,
  className = "flex flex-col gap-2.5 px-5 pt-2.5 pb-[30px]",
  wide = false,
  large = false,
  children,
}: {
  /** 화면 낭독기가 읽을 이름 */
  label: string;
  /** 지금 보여주는 내용의 이름. 바뀌면 시트는 그대로 두고 내용만 바꾼다 */
  view?: string;
  onClose: () => void;
  /** 내용의 여백과 높이 */
  className?: string;
  /** 데스크톱에서 520px까지 넓게 띄운다 (고를 것이 많은 창, 시안 8d-3) */
  wide?: boolean;
  /** 데스크톱에서 820px까지 띄운다 (왼쪽과 오른쪽 두 칸으로 나누는 창: 내 로드맵의 담기) */
  large?: boolean;
  children: ReactNode;
}) {
  const sheet = useSheet(onClose);
  // 내용이 바뀌면 누르던 버튼이 사라지므로 초점을 시트로 되돌린다
  useEffect(() => {
    sheet.current?.focus({ preventScroll: true });
  }, [view, sheet]);

  // 처음 올라올 때는 흐려지지 않고, 내용이 바뀔 때만 서서히 나타난다. 한 번이라도 바뀌면 null이 된다
  const [firstView, setFirstView] = useState<string | null>(view);
  if (firstView !== null && firstView !== view) setFirstView(null);

  // 휴대폰에서는 아래에서 올라오는 시트다. 데스크톱에서는 화면 가운데의 창이라 제자리에서 나타난다 (2026-12-19)
  const desktop = useIsDesktop();
  const away = desktop ? { opacity: 0, scale: 0.96 } : { y: "100%" };

  // 시트의 높이는 내용의 높이를 따라간다
  const content = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  useEffect(() => {
    if (!content.current) return;
    const observer = new ResizeObserver(([entry]) => setHeight(entry.borderBoxSize[0].blockSize));
    observer.observe(content.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center pl-[var(--side,0px)] lg:items-center">
      <motion.button
        type="button"
        aria-label="닫기"
        onClick={onClose}
        className="bg-ink/45 absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: 0.15, ease: "easeOut" } }}
        transition={{ duration: 0.2 }}
      />
      <motion.div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={cn(
          "relative w-full max-w-[430px] rounded-t-[20px] bg-white outline-none lg:rounded-[20px]",
          wide && "lg:max-w-[520px]",
          large && "lg:max-w-[820px]",
        )}
        initial={away}
        animate={{ opacity: 1, scale: 1, y: 0, height }}
        exit={{ ...away, transition: { duration: 0.15, ease: "easeOut" } }}
        transition={{ duration: desktop ? 0.2 : 0.25, ease: "easeOut" }}
      >
        <div ref={content} className="flex flex-col">
          <span
            aria-hidden="true"
            // 끌어서 닫는 손잡이 모양은 휴대폰에서만 보인다. 데스크톱에서는 자리만 남긴다
            className="bg-line-strong mt-2.5 h-[5px] w-10 flex-none self-center rounded-full lg:invisible"
          />
          <motion.div
            key={view}
            className={className}
            initial={firstView === null ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
          >
            {children}
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}

/** 시트의 제목 줄. 앞 단계가 있으면 왼쪽에 뒤로 가기를 둔다. */
export function SheetTitle({ children, onBack }: { children: ReactNode; onBack?: () => void }) {
  return (
    <div className="flex items-center pt-1.5 pb-0.5">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label="뒤로"
          // 제목 줄이 높아지지 않게 위아래로 넘치게 둔다
          className="-my-2.5 -ml-3.5 flex size-11 flex-none items-center justify-center"
        >
          <BackIcon size={22} />
        </button>
      )}
      <h2 className="text-xl font-extrabold tracking-[-0.02em]">{children}</h2>
    </div>
  );
}

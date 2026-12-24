"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { BottomBar } from "@/components/layout/BottomBar";
import { Button } from "@/components/ui";
import { AnimatePresence } from "@/components/ui/motion";

/** 데스크톱에서 표 아래에 두는 단추 줄의 높이와, 그 위의 틈 (화면 뿌리의 lg:gap-[18px]) */
export const ACTIONS_HEIGHT = 48;
export const ACTIONS_GAP = 18;

/**
 * 시간표 아래의 단추: 시간표 추천과 강의 찾기. 강의 찾기를 열면 사라진다.
 * 휴대폰은 네브바 위의 큰 버튼 자리에, 데스크톱은 표 아래 오른쪽에 둔다 (2026-12-18).
 */
export function TimetableActions({
  desktop,
  finding,
  empty,
  recommendHref,
  onFind,
}: {
  desktop: boolean;
  finding: boolean;
  /** 담은 강의가 없는지. 휴대폰의 빈 시간표에는 강의 찾기가 안내 안에 있어 여기서는 뺀다 */
  empty: boolean;
  recommendHref: string;
  onFind: () => void;
}) {
  return (
    <>
      {!finding && !desktop && (
        <BottomBar>
          <Link
            href={recommendHref}
            className="press bg-surface flex h-14 flex-1 items-center justify-center rounded-2xl text-base font-bold"
          >
            시간표 추천
          </Link>
          {!empty && (
            <Button onClick={onFind} className="flex-1">
              강의 찾기
            </Button>
          )}
        </BottomBar>
      )}
      <AnimatePresence initial={false}>
        {!finding && desktop && (
          <motion.div
            key="actions"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: ACTIONS_HEIGHT }}
            exit={{
              opacity: 0,
              height: 0,
              marginTop: -ACTIONS_GAP,
              transition: { duration: 0.15 },
            }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="flex flex-none justify-end gap-2 overflow-hidden"
          >
            <button
              type="button"
              onClick={onFind}
              className="press h-12 flex-none rounded-[14px] bg-white px-7 text-[15px] font-bold"
            >
              강의 찾기
            </button>
            <Link
              href={recommendHref}
              className="press bg-primary flex h-12 flex-none items-center rounded-[14px] px-7 text-[15px] font-bold text-white"
            >
              시간표 추천
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

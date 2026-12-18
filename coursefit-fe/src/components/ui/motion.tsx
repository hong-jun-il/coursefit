"use client";

import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { createContext, use, useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/utils/cn";

/**
 * 화면이 처음 나타날 때의 움직임 조각들. 화면을 처음 불러왔을 때만 움직이고(intro),
 * 이미 받아 둔 데이터로 바로 그릴 때는 처음부터 최종 모양으로 둔다.
 */
const IntroContext = createContext(false);
/** 막대의 바탕(Track)이 화면에 들어왔는지 */
const SeenContext = createContext(true);

const EASE = "easeOut";

/** 카드들을 위에서부터 차례로 올린다. 자식은 Rise로 감싼다. */
export function Intro({
  play,
  className,
  children,
}: {
  /** 등장 효과를 틀지. 데이터를 기다렸다가 그릴 때만 true */
  play: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <IntroContext value={play}>
      <motion.div
        className={className}
        initial={play ? "hidden" : false}
        animate="show"
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07 } } }}
      >
        {children}
      </motion.div>
    </IntroContext>
  );
}

/** Intro 안에서 차례로 나타나는 한 덩어리. */
export function Rise({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <motion.div
      className={className}
      variants={{
        hidden: { opacity: 0, y: 12 },
        show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE } },
      }}
    >
      {children}
    </motion.div>
  );
}

/** 0에서 값까지 올라가는 숫자. 화면 낭독기에는 최종 값만 읽힌다. */
export function CountUp({
  value,
  decimals = 0,
  format = String,
}: {
  value: number;
  /** 세는 동안 보여줄 소수 자릿수 */
  decimals?: number;
  format?: (value: number) => string;
}) {
  const intro = use(IntroContext);
  const still = useReducedMotion() || !intro;
  const count = useMotionValue(still ? value : 0);
  const text = useTransform(count, (n) => format(Number(n.toFixed(decimals))));

  useEffect(() => {
    if (still) {
      count.set(value);
      return;
    }
    const controls = animate(count, value, { duration: 0.6, ease: EASE });
    return () => controls.stop();
  }, [count, value, still]);

  return (
    <>
      <span className="sr-only">{format(value)}</span>
      <motion.span aria-hidden="true">{text}</motion.span>
    </>
  );
}

/** 막대의 바탕. 화면에 들어오면 안의 Fill이 차오른다. label을 주면 값을 읽어 주는 그림이 된다. */
export function Track({
  label,
  className,
  children,
}: {
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });
  return (
    <div ref={ref} role={label ? "img" : undefined} aria-label={label} className={className}>
      <SeenContext value={seen}>{children}</SeenContext>
    </div>
  );
}

/**
 * Track 안에서 차오르는 부분. size는 "62%" 같은 비율이다.
 * Motion이 아니라 CSS 전환으로 움직인다. 다른 탭에 다녀와 화면이 다시 나타날 때
 * Motion은 처음 모양에서 다시 시작하지만, CSS 전환은 값이 바뀔 때만 움직이기 때문이다.
 */
export function Fill({
  size,
  axis = "width",
  delay = 0,
  className,
}: {
  size: string;
  axis?: "width" | "height";
  delay?: number;
  className?: string;
}) {
  const intro = use(IntroContext);
  const seen = use(SeenContext);
  return (
    <div
      className={cn(
        "duration-500 ease-out motion-reduce:transition-none",
        axis === "width" ? "transition-[width]" : "transition-[height]",
        className,
      )}
      style={{ [axis]: seen || !intro ? size : 0, transitionDelay: `${delay}s` }}
    />
  );
}

"use client";

import {
  animate,
  AnimatePresence as MotionPresence,
  motion,
  PresenceContext,
  useInView,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type AnimatePresenceProps,
} from "motion/react";
import {
  Children,
  createContext,
  use,
  useEffect,
  useMemo,
  useRef,
  type ContextType,
  type ReactNode,
} from "react";
import { cn } from "@/utils/cn";

const ALWAYS: NonNullable<ContextType<typeof PresenceContext>> = {
  id: "always",
  isPresent: true,
  register: () => () => {},
};

/**
 * 안의 조각이 처음 나타날 때만 움직이게 한다. 앱 전체를 한 번 감싼다 (`app/providers.tsx`).
 * 떠난 화면은 숨긴 채 남아 있다가 돌아오면 다시 나타나는데, 그때 Motion은 조각마다 initial부터 다시 재생한다.
 * 그러면 다녀올 때마다 화면이 번쩍이므로, 떠날 때의 모양 그대로 나타나게 한다.
 */
export function KeepShown({ children }: { children: ReactNode }) {
  const presence = use(PresenceContext);
  const value = useMemo(() => ({ ...ALWAYS, ...presence, keepValuesOnRemount: true }), [presence]);
  return <PresenceContext value={value}>{children}</PresenceContext>;
}

/**
 * Motion의 AnimatePresence와 같다. AnimatePresence의 자식에는 바깥의 KeepShown이 닿지 않아서 자식마다 다시 감싼다.
 * 연 채로 다른 화면에 다녀올 수 있는 것(펼친 목록, 옆 칸, 카드)은 Motion의 것 대신 이것으로 여닫는다.
 */
export function AnimatePresence({
  children,
  ...props
}: AnimatePresenceProps & { children?: ReactNode }) {
  return (
    <MotionPresence {...props}>
      {Children.map(children, (child) => child && <KeepShown>{child}</KeepShown>)}
    </MotionPresence>
  );
}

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

/** Track 안에서 차오르는 부분. size는 "62%" 같은 비율이다. 값이 바뀔 때만 움직이도록 CSS 전환을 쓴다. */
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

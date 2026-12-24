"use client";

import { useRef, useState, type PointerEventHandler, type RefObject } from "react";
import type { PlanSpot } from "@/types/admin";
import { cn } from "@/utils/cn";
import { RightIcon } from "../components/icons";
import { Popup } from "../components/Popup";
import { keyOf, sameSpot, type Placed } from "./plan";
import { SpotPicker } from "./SpotPicker";

/** 카드 안의 글: 이름, 필수·추천(또는 폐강), 과목코드와 이수구분. */
function CardText({ course }: { course: Placed }) {
  return (
    <>
      <span className="flex w-full items-start justify-between gap-1.5">
        <span className="min-w-0 text-sm leading-[1.35] font-bold [overflow-wrap:anywhere] break-keep">
          {course.name}
        </span>
        <span
          className={cn(
            "flex-none text-[12.5px] leading-[1.5]",
            course.tag
              ? "text-warn font-extrabold"
              : course.must
                ? "text-primary-strong font-extrabold"
                : "text-muted font-semibold",
          )}
        >
          {course.tag ?? (course.must ? "필수" : "추천")}
        </span>
      </span>
      <span className="text-muted text-[12.5px] tabular-nums">
        {[course.code, course.category].filter(Boolean).join(" · ")}
      </span>
    </>
  );
}

const SHAPE =
  "flex w-full flex-col items-start gap-[3px] rounded-[10px] border bg-white px-2.5 py-[9px] text-left";

/** 학기에 놓은 과목 하나. 누르면 메뉴가 뜨고(시안 A2-4), 끌면 다른 학기로 옮긴다. */
export function CourseCard({
  course,
  held,
  moved,
  onGrab,
  onMust,
  onMove,
  onRemove,
}: {
  course: Placed;
  /** 끌고 있는 과목인지. 원래 자리에는 빈칸을 남긴다 */
  held: boolean;
  /** 방금 끌었는지. 끌고 난 뒤의 누름으로 메뉴가 뜨지 않게 한다 */
  moved: RefObject<boolean>;
  onGrab: PointerEventHandler<HTMLElement>;
  onMust: (must: boolean) => void;
  onMove: (spot: PlanSpot) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState<"menu" | "spots" | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(null);
    trigger.current?.focus({ preventScroll: true });
  };
  const run = (action: () => void) => {
    close();
    action();
  };
  const row =
    "hover:bg-surface flex min-h-10 w-full items-center justify-between rounded-lg px-2.5 text-left text-sm font-semibold";
  return (
    <div className="relative" data-drag-id={keyOf(course)}>
      {held && (
        <span
          aria-hidden="true"
          className="border-line-strong bg-surface absolute inset-0 rounded-[10px] border-[1.5px] border-dashed"
        />
      )}
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open !== null}
        // 손가락으로는 화면을 넘겨야 하므로, 끌어 옮기기는 마우스와 펜으로만 한다. 손가락은 메뉴에서 옮긴다
        onPointerDown={(event) => event.pointerType !== "touch" && onGrab(event)}
        onClick={() => !moved.current && setOpen("menu")}
        className={cn(
          SHAPE,
          "transition-colors duration-150",
          course.tag ? "border-warn-line" : "border-line hover:border-line-strong",
          open && "border-primary hover:border-primary",
          held && "opacity-0",
        )}
      >
        <CardText course={course} />
      </button>
      <Popup
        open={open !== null}
        onClose={close}
        className={cn("w-[208px]", course.year === 4 ? "right-0" : "left-0")}
      >
        {open === "spots" ? (
          <div className="p-3">
            <span className="text-muted block pb-2.5 text-[13px] font-bold">옮길 학기</span>
            <SpotPicker
              autoFocus
              value={course}
              onChange={(spot) => run(() => sameSpot(spot, course) || onMove(spot))}
            />
          </div>
        ) : (
          <div role="menu" aria-label={course.name} className="p-1.5">
            <button
              type="button"
              role="menuitem"
              autoFocus
              onClick={() => run(() => onMust(!course.must))}
              className={row}
            >
              {course.must ? "추천으로 바꾸기" : "필수로 바꾸기"}
            </button>
            <button type="button" role="menuitem" onClick={() => setOpen("spots")} className={row}>
              다른 학기로 옮기기
              <RightIcon className="text-muted" />
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => run(onRemove)}
              className={cn(row, "text-danger")}
            >
              빼기
            </button>
          </div>
        )}
      </Popup>
    </div>
  );
}

/** 끌고 있는 동안 손을 따라다니는 카드 (시안 A2-4-1). */
export function FloatingCard({
  course,
  left,
  top,
  width,
}: {
  course: Placed;
  left: number;
  top: number;
  width: number;
}) {
  return (
    <div
      aria-hidden="true"
      style={{ left, top, width }}
      className={cn(
        SHAPE,
        "border-primary pointer-events-none fixed z-50 rotate-[-2.5deg] shadow-[0_16px_36px_rgba(3,46,110,0.26)]",
      )}
    >
      <CardText course={course} />
    </div>
  );
}

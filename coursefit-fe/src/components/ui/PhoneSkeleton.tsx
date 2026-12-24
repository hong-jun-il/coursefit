import type { ReactNode } from "react";
import { cn } from "@/utils/cn";
import { Spinner } from "./Spinner";

/** 화면을 불러오는 동안의 뼈대를 감싼다. 뼈대는 휴대폰 화면의 모양이라, 배치가 다른 데스크톱에는 불러오는 중 표시를 둔다. */
export function PhoneSkeleton({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <>
      <div
        role="status"
        aria-label="불러오는 중이에요"
        className={cn(
          "flex flex-1 animate-pulse flex-col motion-reduce:animate-none lg:hidden",
          className,
        )}
      >
        {children}
      </div>
      <div className="hidden flex-1 flex-col lg:flex">
        <Spinner />
      </div>
    </>
  );
}

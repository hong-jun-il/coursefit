import type { ReactNode } from "react";

/** 화면의 큰 버튼을 두는 자리. 스크롤해도 네브바 바로 위에 붙어 있다. 버튼의 높이는 56px(h-14)로 맞춘다. */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div
      data-bottom-bar
      className="border-surface-2 sticky bottom-[84px] z-[5] mt-auto flex flex-none gap-2 border-t bg-white px-5 py-3 lg:bottom-0"
    >
      {children}
    </div>
  );
}

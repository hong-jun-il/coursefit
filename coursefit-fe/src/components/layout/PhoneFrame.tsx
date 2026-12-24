import type { ReactNode } from "react";

/**
 * 화면 틀. 휴대폰에서는 화면을 꽉 채우고, 조금 넓은 화면에서는 가운데 카드로 보인다.
 * 데스크톱 너비(1024px~)에서는 왼쪽에 메뉴(side)를 두고 나머지를 본문으로 쓴다 (시안 8).
 * 관리자 화면(data-admin)은 휴대폰 틀에 넣지 않고 어느 너비에서나 화면을 다 쓴다.
 */
export function PhoneFrame({ side, children }: { side?: ReactNode; children: ReactNode }) {
  return (
    <div className="lg:bg-surface flex min-h-dvh justify-center has-[[data-admin]]:py-0 sm:py-8 lg:justify-start lg:py-0">
      {side}
      <main className="flex min-h-dvh w-full max-w-[430px] flex-col bg-white has-[[data-admin]]:max-w-none has-[[data-admin]]:rounded-none has-[[data-admin]]:shadow-none sm:min-h-[844px] sm:rounded-[20px] sm:shadow-[0_0_0_1px_var(--color-line-strong),0_20px_50px_rgba(3,46,110,0.14)] lg:min-h-dvh lg:max-w-none lg:min-w-0 lg:flex-1 lg:rounded-none lg:bg-transparent lg:shadow-none">
        {children}
      </main>
    </div>
  );
}

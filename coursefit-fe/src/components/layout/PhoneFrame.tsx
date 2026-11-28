import type { ReactNode } from "react";

/** 모바일 화면 틀. 휴대폰에서는 화면을 꽉 채우고, 넓은 화면에서는 가운데 카드로 보인다. */
export function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh justify-center sm:py-8">
      <main className="flex min-h-dvh w-full max-w-[430px] flex-col bg-white sm:min-h-[844px] sm:rounded-[20px] sm:shadow-[0_0_0_1px_var(--color-line-strong),0_20px_50px_rgba(3,46,110,0.14)]">
        {children}
      </main>
    </div>
  );
}

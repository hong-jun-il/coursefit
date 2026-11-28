import type { ReactNode } from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { PhoneFrame } from "@/components/layout/PhoneFrame";

/** 온보딩을 마친 뒤의 화면들이 함께 쓰는 틀. 하단 네브바는 여기에 한 번만 두고, 위 내용만 바뀐다. */
export default function MainLayout({ children }: { children: ReactNode }) {
  return (
    <PhoneFrame>
      <div className="flex flex-1 flex-col">{children}</div>
      <BottomNav />
    </PhoneFrame>
  );
}

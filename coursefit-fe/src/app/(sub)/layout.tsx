import type { ReactNode } from "react";
import { PhoneFrame } from "@/components/layout/PhoneFrame";

/** 홈에서 한 단계 들어간 화면의 틀. 하단 네브바 없이 위쪽에 뒤로 가기만 있다. */
export default function SubLayout({ children }: { children: ReactNode }) {
  return <PhoneFrame>{children}</PhoneFrame>;
}

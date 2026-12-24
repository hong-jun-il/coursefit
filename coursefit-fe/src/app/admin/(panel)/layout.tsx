import type { ReactNode } from "react";
import { AdminFrame } from "@/features/admin/components/AdminFrame";

// 누구인지 확인한 뒤에야 화면을 그린다. 그래서 주소를 열자마자 내용이 보이는지 살피는 개발 서버의 검사에서
// 이 틀과 아래의 화면들을 뺀다 (화면마다 instant를 따로 적어야 한다)
export const instant = false;

/** 로그인한 관리자의 화면들. 왼쪽 메뉴가 여기에 한 번만 있다. */
export default function AdminPanelLayout({ children }: { children: ReactNode }) {
  return <AdminFrame>{children}</AdminFrame>;
}

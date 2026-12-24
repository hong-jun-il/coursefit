import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: { default: "한길 관리자", template: "%s · 한길 관리자" },
  robots: { index: false, follow: false },
};

/** 관리자 화면. data-admin을 보고 휴대폰 틀(PhoneFrame)을 벗고, 학생의 메뉴는 주소를 보고 숨는다. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div data-admin data-wide className="flex flex-1 flex-col">
      {children}
    </div>
  );
}

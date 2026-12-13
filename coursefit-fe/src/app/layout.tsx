import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { PhoneFrame } from "@/components/layout/PhoneFrame";
import "./globals.css";
import { Providers } from "./providers";

const pretendard = localFont({
  // Pretendard 1.3.9에서 자주 쓰는 한글 2,350자(KS X 1001)와 영문·숫자·기호, 우리 데이터에 나오는 글자만 남긴 파일.
  // 빠진 글자는 대체 글꼴로 보인다. 라이선스(OFL)에 따라 고친 글꼴에는 Pretendard라는 이름을 쓰지 않는다.
  src: "./fonts/CourseFitSans.woff2",
  weight: "45 920",
  variable: "--font-pretendard",
  // 자동으로 끼는 대체 글꼴(Arial)에는 한글이 없다. 대체 글꼴은 globals.css의 --font-sans에 적는다.
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "한길 · 졸업 로드맵",
  // 홈 화면에 추가할 때 아이콘 아래에 붙는 이름. 아이콘은 app/icon.svg, favicon.ico, apple-icon.png (시안 "한길 파비콘" A안)
  appleWebApp: { title: "한길" },
  description: "한성대학교 진로 로드맵: 졸업요건에 맞춰 남은 학기를 채워 드려요.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${pretendard.variable} h-full`}>
      <body className="min-h-full">
        <Providers>
          {/* 화면 틀과 하단 네브바는 여기에 한 번만 둔다. 어느 페이지로 가도 다시 만들어지지 않는다. */}
          <PhoneFrame>
            <div className="flex flex-1 flex-col">{children}</div>
            <Suspense fallback={<div className="min-h-[84px] flex-none" />}>
              <BottomNav />
            </Suspense>
          </PhoneFrame>
        </Providers>
      </body>
    </html>
  );
}

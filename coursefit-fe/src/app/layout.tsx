import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { PhoneFrame } from "@/components/layout/PhoneFrame";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "CourseFit",
  description: "한성대학교 진로 로드맵: 졸업요건에 맞춰 남은 학기를 채워 드려요.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full">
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

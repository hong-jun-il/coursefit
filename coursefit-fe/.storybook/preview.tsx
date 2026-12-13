import type { Preview } from "@storybook/nextjs-vite";
import localFont from "next/font/local";
import "../src/app/globals.css";

// app/layout.tsx와 같은 글꼴. 화면에서는 이 변수를 --font-sans가 쓴다.
const pretendard = localFont({
  src: "../src/app/fonts/CourseFitSans.woff2",
  weight: "45 920",
  variable: "--font-pretendard",
  adjustFontFallback: false,
});

// app/layout.tsx처럼 <html>에 단다. --font-sans가 :root에서 이 변수를 읽기 때문이다.
document.documentElement.classList.add(pretendard.variable);

const preview: Preview = {
  parameters: {
    layout: "fullscreen",
    viewport: { defaultViewport: "mobile2" },
  },
};

export default preview;

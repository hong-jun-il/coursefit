import type { NextConfig } from "next";
import pkg from "./package.json";

const apiBase = process.env.API_BASE_URL ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // 개발 서버를 휴대폰 같은 다른 기기에서 열 때, 그 주소를 .env.local의 DEV_ORIGINS에 쉼표로 적는다.
  allowedDevOrigins: process.env.DEV_ORIGINS?.split(","),
  // MY의 앱 정보에 보여줄 버전. package.json의 값을 그대로 쓴다.
  env: { NEXT_PUBLIC_APP_VERSION: pkg.version },
  images: {
    // 비교과 프로그램의 대표 이미지와 포스터. 파일을 우리 쪽에 저장하지 않고, 보여줄 때 크기만 줄인다.
    remotePatterns: [
      { protocol: "https", hostname: "hsportal.hansung.ac.kr", pathname: "/attachment/view/**" },
    ],
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // 브라우저는 같은 출처의 /api만 부르고, Next.js가 FastAPI로 넘긴다 (CORS 설정이 필요 없다).
  rewrites() {
    return [{ source: "/api/:path*", destination: `${apiBase}/api/:path*` }];
  },
};

export default nextConfig;

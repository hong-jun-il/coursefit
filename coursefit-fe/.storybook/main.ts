import type { StorybookConfig } from "@storybook/nextjs-vite";
import tailwindcss from "@tailwindcss/vite";
import { mergeConfig } from "vite";

const config: StorybookConfig = {
  stories: ["../src/**/*.stories.@(ts|tsx)"],
  framework: { name: "@storybook/nextjs-vite", options: {} },
  staticDirs: ["../public"],
  viteFinal: (vite) =>
    mergeConfig(vite, {
      // 앱은 Turbopack의 로더로 Tailwind를 돌린다. 스토리북은 Vite라 Vite 플러그인을 쓴다.
      plugins: [tailwindcss()],
      // 스토리가 백엔드의 카탈로그 JSON(../coursefit-be/data/catalog)을 그대로 읽는다
      server: { fs: { allow: [".."] } },
    }),
};

export default config;

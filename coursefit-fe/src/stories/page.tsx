import type { Decorator, Parameters } from "@storybook/nextjs-vite";
import { Fragment, Suspense } from "react";
import ChatsLayout from "@/app/(sub)/my/chats/layout";
import OnboardingLayout from "@/app/onboarding/layout";
import { Providers } from "@/app/providers";
import { BottomNav } from "@/components/layout/BottomNav";
import { PhoneFrame } from "@/components/layout/PhoneFrame";
import { installMockApi, type Persona } from "./mockApi";

type RouteOptions = {
  /** 누구로 들어왔는지. null이면 로그인 전이다. 기본은 트랙을 확정한 3학년(confirmed) */
  student?: Persona | null;
  /** 주소의 ?값 */
  query?: Record<string, string>;
  /** 주소의 [id] 같은 값 */
  params?: Record<string, string>;
  /** "GET /home"처럼 적어 그 응답만 바꾼다 */
  api?: Record<string, unknown>;
};

/** 스토리 하나가 어느 주소의 화면인지 적는다. 네브바의 선택 표시와 화면이 읽는 주소 값이 여기서 나온다. */
export function route(pathname: string, options: RouteOptions = {}): Parameters {
  return {
    nextjs: {
      appDirectory: true,
      navigation: {
        pathname,
        query: options.query ?? {},
        segments: Object.entries(options.params ?? {}),
      },
    },
    page: {
      student: options.student === undefined ? "confirmed" : options.student,
      api: options.api,
    },
  };
}

/** 앱의 틀(app/layout.tsx)과 같게 감싼다: 화면 틀, 하단 네브바, 서버 상태 캐시. 온보딩은 온보딩 헤더를, 채팅은 채팅 목록을 얹는다. */
const frame: Decorator = (Story, context) => {
  const pathname: string = context.parameters.nextjs?.navigation?.pathname ?? "/";
  const Layout = pathname.startsWith("/onboarding")
    ? OnboardingLayout
    : pathname.startsWith("/my/chats")
      ? ChatsLayout
      : Fragment;
  const screen = (
    <Layout>
      <Story />
    </Layout>
  );
  return (
    // 스토리마다 캐시를 새로 만든다
    <Providers key={context.id}>
      <PhoneFrame>
        <div className="flex flex-1 flex-col">{screen}</div>
        <Suspense fallback={<div className="min-h-[84px] flex-none" />}>
          <BottomNav />
        </Suspense>
      </PhoneFrame>
    </Providers>
  );
};

/** 페이지 스토리의 공통 설정. meta에 펼쳐 넣는다. */
export const pageMeta = {
  decorators: [frame],
  parameters: { layout: "fullscreen" },
  beforeEach: ({ parameters }: { parameters: Parameters }) =>
    installMockApi(parameters.page?.student ?? null, parameters.page?.api),
};

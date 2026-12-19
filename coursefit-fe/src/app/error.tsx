"use client";

import { Button } from "@/components/ui";

/** 화면을 그리다 뜻하지 않은 오류가 났을 때. 하단 네브바는 레이아웃에 있어 그대로 남는다. */
export default function ErrorScreen({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
      <h1 className="text-[19px] font-extrabold tracking-[-0.02em]">화면을 불러오지 못했어요</h1>
      <Button block={false} onClick={retry}>
        다시 시도
      </Button>
    </div>
  );
}

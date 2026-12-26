"use client";

import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { ApiError, errorMessage } from "@/lib/api";
import { Notice } from "./Notice";

/** 화면의 데이터를 받지 못했을 때. 다시 하면 될 수 있는 오류에는 다시 시도 버튼을 둔다. */
export function LoadError({ error }: { error: unknown }) {
  const client = useQueryClient();
  const busy = useIsFetching() > 0;
  // 없는 글, 공개하지 않은 로드맵처럼 다시 해도 같은 것(4xx)에는 버튼을 두지 않는다
  const status = error instanceof ApiError ? error.status : 0;
  const final = status >= 400 && status < 500;
  if (status === 401) return null; // 곧 로그인 화면으로 간다 (hooks/useLoginExpired)
  return (
    <div className="flex flex-col gap-2.5">
      <Notice tone="danger">{errorMessage(error)}</Notice>
      {!final && (
        <button
          type="button"
          disabled={busy}
          // 연결이 끊기면 한 화면의 여러 데이터가 함께 실패하므로, 실패한 것을 모두 다시 받는다
          onClick={() =>
            client.refetchQueries({
              type: "active",
              predicate: (query) => query.state.status === "error",
            })
          }
          className="border-primary-line text-primary-strong press h-12 rounded-[14px] border bg-white text-[15px] font-bold disabled:opacity-60"
        >
          다시 시도
        </button>
      )}
    </div>
  );
}

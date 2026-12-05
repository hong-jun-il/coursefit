"use client";

import { useState } from "react";
import { cn } from "@/utils/cn";
import { withRo } from "@/utils/korean";
import { AddButton } from "@/components/ui";
import { Hint, SearchBox } from "./parts";
import type { AddActions } from "./useAddItem";

const KINDS = ["인턴십", "동아리", "공모전", "대외활동", "어학", "기타"];

/** 3a-8 교외 활동: 목록이 없어서 이름을 적고 어떤 활동인지 골라 담는다. */
export function ActivityTab({ actions }: { actions: AddActions }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<string | null>(null);
  const typed = name.trim();

  return (
    <>
      <SearchBox label="활동 이름" value={name} onChange={setName} />
      <div className="flex flex-col px-5 pt-3">
        <h3 className="text-muted pb-2 text-[13.5px] font-bold">어떤 활동인가요?</h3>
        <div role="group" aria-label="활동 종류" className="flex flex-wrap gap-1.5">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={k === kind}
              onClick={() => setKind(k)}
              className={cn(
                "flex min-h-9 items-center rounded-full px-3 text-[13.5px] font-bold transition-colors duration-200",
                k === kind ? "bg-ink text-white" : "bg-surface text-ink",
              )}
            >
              {k}
            </button>
          ))}
        </div>
        {typed && kind && (
          <div className="bg-primary-soft mt-3.5 flex min-h-14 items-center gap-2.5 rounded-[14px] pr-2 pl-4">
            <span className="text-primary-deep min-w-0 flex-1 text-[14.5px] font-bold break-words">
              &quot;{typed}&quot; {withRo(kind)} 담기
            </span>
            <AddButton
              name={typed}
              added={false}
              disabled={actions.pending}
              onClick={() => {
                actions.add({ lane: "교외", name: typed, activity: kind });
                setName("");
              }}
            />
          </div>
        )}
        <Hint>
          교외 활동은 목록이 없어서 직접 적어요. 내 로드맵에만 보이고, 졸업요건 계산에는 들어가지
          않아요.
        </Hint>
      </div>
    </>
  );
}

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SheetTitle } from "@/components/ui/BottomSheet";
import { LoadError } from "@/components/ui/LoadError";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { RetryTerm, RoadmapItem } from "@/types/roadmap";
import { credits } from "@/utils/format";
import { withEul } from "@/utils/korean";
import { roadmapApi } from "../api";
import { termName } from "./parts";

/** 3a-2d 다시 담을 학기: 지난 학기에 못 들은 과목을, 그 과목이 열리는 앞으로의 학기에 담는다. */
export function RetrySheet({
  roadmapId,
  item,
  onDone,
}: {
  roadmapId: number;
  item: RoadmapItem;
  /** 담고 나면 부른다. 담은 학기를 펼쳐 보여준다 */
  onDone: (term: RetryTerm) => void;
}) {
  const client = useQueryClient();
  const code = item.code ?? null;
  const { data, error } = useQuery({
    queryKey: queryKeys.retry(roadmapId, code, item.name),
    queryFn: () => roadmapApi.retry(roadmapId, code, item.name),
  });
  const add = useMutation({
    mutationFn: (term: RetryTerm) =>
      roadmapApi.addItem({
        roadmap_id: roadmapId,
        year: term.year,
        term: term.term,
        lane: "교과",
        name: data?.name ?? item.name,
        code: data?.code ?? code,
        unit_id: data?.unit_id,
      }),
    onSuccess: (_ok, term) => {
      client.invalidateQueries({ queryKey: queryKeys.roadmap });
      client.invalidateQueries({ queryKey: queryKeys.home });
      onDone(term);
    },
    onError: (e) => toast(errorMessage(e)),
  });

  return (
    <>
      <div className="flex flex-col gap-1">
        <SheetTitle>{withEul(item.name)} 담을 학기</SheetTitle>
        {data?.semester && (
          <p className="text-muted text-[13px]">{data.semester}학기에 열리는 과목이에요</p>
        )}
      </div>
      {error ? (
        <LoadError error={error} />
      ) : (
        <ul className="flex min-h-[60px] flex-col">
          {data?.terms.map((term) => (
            <li
              key={`${term.year}-${term.term}`}
              className="border-surface-2 flex min-h-[60px] items-center gap-3 border-t py-2 first:border-t-0"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[15px] font-bold">
                  {termName(term)}
                  {term.new && " 추가하기"}
                </span>
                {!term.new && (
                  <span className="text-muted text-[13px]">
                    {credits(term.credits)}학점 담음 · 최대 {term.max_credits}학점
                  </span>
                )}
              </span>
              <button
                type="button"
                disabled={!term.room || add.isPending}
                aria-label={`${termName(term)}에 담기`}
                onClick={() => add.mutate(term)}
                className="bg-primary press relative flex h-9 flex-none items-center rounded-[10px] px-3.5 text-sm font-bold text-white after:absolute after:-inset-1 disabled:opacity-40"
              >
                담기
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

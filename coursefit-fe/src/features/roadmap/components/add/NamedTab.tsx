"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { useDebounced } from "@/hooks/useDebounced";
import { queryKeys } from "@/lib/queryKeys";
import type { RoadmapTerm } from "@/types/roadmap";
import { roadmapApi } from "../../api";
import { AddButton } from "@/components/ui";
import { DirectInput, Hint, OptionRow, SearchBox, SectionTitle, StateText } from "./parts";
import type { AddActions } from "./useAddItem";

/**
 * 3a-6 자격증 · 3a-7 비교과: 목록에서 이름으로 찾아 담고, 목록에 없으면 적은 이름 그대로 담는다.
 * 두 탭은 찾는 곳과 문구만 다르다.
 */
export function NamedTab({
  roadmapId,
  term,
  actions,
  tab,
  lane,
  searchLabel,
  resultsTitle,
  hint,
}: {
  roadmapId: number;
  term: RoadmapTerm;
  actions: AddActions;
  tab: "program" | "certificate";
  lane: "비교과" | "자격증";
  searchLabel: string;
  resultsTitle: string;
  hint: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const typed = query.trim();
  const settled = useDebounced(typed);
  const { data } = useQuery({
    queryKey: queryKeys.addOptions(roadmapId, term.year, term.term, tab, settled),
    queryFn: () => roadmapApi.namedOptions(roadmapId, term, tab, settled),
    placeholderData: keepPreviousData,
    enabled: settled.length > 0,
  });
  const results = settled && typed ? (data?.results ?? []) : [];
  // 적은 이름과 똑같은 것이 목록에 있으면 직접 입력을 권하지 않는다
  const listed = results.some((r) => r.name === typed);

  return (
    <>
      <SearchBox label={searchLabel} value={query} onChange={setQuery} />
      <div className="flex flex-col px-5">
        {results.length > 0 && (
          <>
            <SectionTitle>{resultsTitle}</SectionTitle>
            <ul className="flex flex-col">
              {results.map((option) => (
                <OptionRow
                  key={option.program_id ?? option.name}
                  name={option.name}
                  detail={option.label}
                  muted={option.state === "added"}
                >
                  {option.state === "added" ? (
                    <StateText>이미 담았어요</StateText>
                  ) : (
                    <AddButton
                      name={option.name}
                      added={false}
                      disabled={actions.pending}
                      onClick={() =>
                        actions.add({ lane, name: option.name, program_id: option.program_id })
                      }
                    />
                  )}
                </OptionRow>
              ))}
            </ul>
          </>
        )}
        {typed && !listed && (
          <>
            <SectionTitle>목록에 없다면</SectionTitle>
            <DirectInput
              name={typed}
              disabled={actions.pending}
              onClick={() => {
                actions.add({ lane, name: typed });
                setQuery("");
              }}
            />
          </>
        )}
        <Hint>{hint}</Hint>
      </div>
    </>
  );
}

"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { AddButton } from "@/components/ui";
import { useDebounced } from "@/hooks/useDebounced";
import { usePrograms } from "@/hooks/usePrograms";
import { queryKeys } from "@/lib/queryKeys";
import type { RoadmapTerm } from "@/types/roadmap";
import { roadmapApi } from "../../api";
import { DirectInput, Hint, OptionRow, SearchBox, SectionTitle, StateText } from "./parts";
import type { AddActions } from "./useAddItem";

/**
 * 3a-6 자격증 · 3a-7 비교과: 목록에서 이름으로 찾아 담고, 목록에 없으면 적은 이름 그대로 담는다.
 * 두 탭은 찾는 곳과 문구만 다르다.
 * 비교과는 찾기 전에도 지금 모집 중인 프로그램을 보여준다 (교과 탭이 이 학기에 열리는 과목을 먼저 보여주듯이).
 * 지난 학기에는 한 활동을 적는 것이라 보여주지 않는다.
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
  const suggest = tab === "program" && term.state !== "done" && !typed;
  const open = usePrograms("open", suggest);
  const openItems = suggest ? (open.data?.items ?? []) : [];
  // 이 학기에 들어 있는 줄. 있으면 "담김 ✓"을 다시 눌러 뺄 수 있다
  const inTerm = (name: string, programId?: number | null) =>
    term.items.find(
      (item) =>
        item.tag === lane &&
        !item.missed &&
        ((programId != null && item.program_id === programId) || item.name === name),
    );
  /**
   * 오른쪽 버튼: 이 학기에 들어 있으면 "담김 ✓"(누르면 뺀다), 다른 학기에 담았으면 글자만, 아니면 "담기".
   * 다른 학기의 것은 그 학기에서 빼야 해서 여기서는 누를 수 없다.
   */
  const action = (name: string, programId: number | null | undefined, elsewhere: boolean) => {
    const item = inTerm(name, programId);
    if (item) {
      return (
        <AddButton
          name={name}
          added
          disabled={actions.pending}
          onClick={() => actions.removeItem(item)}
        />
      );
    }
    if (elsewhere) return <StateText>이미 담았어요</StateText>;
    return (
      <AddButton
        name={name}
        added={false}
        disabled={actions.pending}
        onClick={() => actions.add({ lane, name, program_id: programId ?? undefined })}
      />
    );
  };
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
              {results.map((option) => {
                const elsewhere =
                  option.state === "added" && !inTerm(option.name, option.program_id);
                return (
                  <OptionRow
                    key={option.program_id ?? option.name}
                    name={option.name}
                    detail={option.label}
                    muted={elsewhere}
                  >
                    {action(option.name, option.program_id, option.state === "added")}
                  </OptionRow>
                );
              })}
            </ul>
          </>
        )}
        {openItems.length > 0 && (
          <>
            <SectionTitle>모집 중인 비교과</SectionTitle>
            <ul className="flex flex-col">
              {openItems.map((program) => (
                <OptionRow
                  key={program.id}
                  name={program.title}
                  detail={[program.institution, program.points ? `+${program.points}P` : null]
                    .filter(Boolean)
                    .join(" · ")}
                  muted={program.saved && !inTerm(program.title, program.id)}
                >
                  {action(program.title, program.id, program.saved)}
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

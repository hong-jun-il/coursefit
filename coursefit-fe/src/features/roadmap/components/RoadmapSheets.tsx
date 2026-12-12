"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { BottomSheet, SheetTitle } from "@/components/ui/BottomSheet";
import { PopMenu, type PopItem } from "@/components/ui/PopMenu";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { useRoadmapStore } from "@/stores/roadmapStore";
import { useSeniorsTabStore } from "@/stores/seniorsTabStore";
import type { MainRoadmap, RoadmapBrief } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { withEul, withRo } from "@/utils/korean";
import { roadmapApi } from "../api";
import { MainTag, roadmapSub } from "./parts";

const NAME_MAX = 12;

/** 3c-1 로드맵 바꾸기 · 3c-3 관리: 저장한 로드맵 목록. 고르면 그 로드맵으로 바뀐다. */
export function RoadmapList({
  data,
  onSelect,
  onCreate,
  onMain,
  onRename,
  onDelete,
}: {
  data: MainRoadmap;
  onSelect: (id: number) => void;
  onCreate: () => void;
  onMain: (id: number) => void;
  onRename: (roadmap: RoadmapBrief) => void;
  onDelete: (roadmap: RoadmapBrief) => void;
}) {
  const menu = (roadmap: RoadmapBrief): PopItem[] => {
    const rename = { label: "이름 변경", onClick: () => onRename(roadmap) };
    // 대표 로드맵은 지울 수 없다
    if (roadmap.main) return [rename];
    return [
      {
        label: "대표 로드맵으로 정하기",
        sub: "공개 중인 로드맵도 바뀌어요",
        onClick: () => onMain(roadmap.id),
      },
      rename,
      { label: "삭제", danger: true, onClick: () => onDelete(roadmap) },
    ];
  };

  return (
    <>
      <div className="flex items-baseline justify-between pt-1.5 pb-0.5">
        <h2 className="text-xl font-extrabold tracking-[-0.02em]">내 로드맵</h2>
        <span className="text-muted text-[13px] tabular-nums">
          {data.roadmaps.length} / {data.limit}
        </span>
      </div>
      <ul className="flex flex-col gap-2.5">
        {data.roadmaps.map((roadmap, i) => {
          const on = roadmap.id === data.id;
          return (
            <li
              key={roadmap.id}
              className={cn(
                "flex min-h-16 items-center gap-2.5 rounded-[14px] border-[1.5px] py-2 pr-1.5 pl-3.5 transition-colors duration-200",
                on ? "border-primary bg-primary-soft" : "border-line bg-white",
              )}
            >
              <button
                type="button"
                aria-current={on ? "true" : undefined}
                onClick={() => onSelect(roadmap.id)}
                className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-[3px] text-left"
              >
                <span className="flex max-w-full items-center gap-1.5">
                  <span className={cn("truncate font-extrabold", on && "text-primary-deep")}>
                    {roadmap.name}
                  </span>
                  {roadmap.main && <MainTag />}
                </span>
                <span className="text-muted max-w-full truncate text-[13px]">
                  {roadmapSub(roadmap)}
                </span>
              </button>
              <PopMenu label={`${roadmap.name} 메뉴`} items={menu(roadmap)} up={i > 0} />
            </li>
          );
        })}
      </ul>
      {data.roadmaps.length < data.limit && (
        <button
          type="button"
          onClick={onCreate}
          className="border-line-dash text-primary flex min-h-[52px] items-center justify-center rounded-[14px] border-[1.5px] border-dashed text-[14.5px] font-bold transition-opacity duration-150 active:opacity-60"
        >
          + 새 로드맵
        </button>
      )}
    </>
  );
}

/** 로드맵 이름 칸. 오른쪽에 적은 글자 수를 보여준다. */
function NameField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-muted text-[13px] font-semibold">
        이름
      </label>
      <div className="border-line focus-within:border-primary flex h-[50px] items-center justify-between gap-2 rounded-[14px] border-[1.5px] px-3.5 transition-colors duration-200">
        <input
          id={id}
          value={value}
          maxLength={NAME_MAX}
          onChange={(event) => onChange(event.target.value)}
          className="min-w-0 flex-1 bg-transparent text-base font-semibold outline-none"
        />
        <span className="text-muted flex-none text-[12.5px] font-medium tabular-nums">
          {value.length} / {NAME_MAX}
        </span>
      </div>
    </div>
  );
}

function ErrorText({ children }: { children: string }) {
  return (
    <p role="alert" className="text-danger text-[13px] font-semibold">
      {children}
    </p>
  );
}

type Source = "copy" | "blank" | "senior";

/** 3c-2 새 로드맵 만들기: 이름을 정하고 어디서 시작할지 고른다. */
export function CreateRoadmap({
  data,
  onBack,
  onClose,
}: {
  /** 지금 보고 있는 로드맵 */
  data: MainRoadmap;
  /** 로드맵 목록으로 돌아간다 */
  onBack: () => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const client = useQueryClient();
  const [name, setName] = useState(data.next_name);
  const [source, setSource] = useState<Source>("copy");
  const select = useRoadmapStore((state) => state.select);
  const setImporting = useRoadmapStore((state) => state.setImporting);
  const setTab = useSeniorsTabStore((state) => state.setTab);
  const create = useMutation({
    mutationFn: roadmapApi.create,
    onSuccess: ({ id }) => {
      select(id);
      client.invalidateQueries({ queryKey: queryKeys.roadmap });
      client.invalidateQueries({ queryKey: queryKeys.shareSettings });
      onClose();
    },
  });
  const typed = name.trim();
  // 가져올 선배를 고르러 가기 전에 미리 걸러 낸다
  const taken = data.roadmaps.some((roadmap) => roadmap.name === typed);

  const submit = () => {
    if (source === "senior") {
      setImporting(typed);
      setTab("ranking");
      onClose();
      router.push("/roadmap/seniors");
    } else {
      create.mutate({ name: typed, source, from_id: data.id });
    }
  };

  const options: { id: Source; label: string; sub: string }[] = [
    { id: "copy", label: "지금 로드맵 복사", sub: `${withEul(data.name)} 그대로 가져와서 고쳐요` },
    { id: "blank", label: "빈 로드맵", sub: "지난 학기 기록만 두고 계획은 비워요" },
    { id: "senior", label: "선배 로드맵에서 가져오기", sub: "랭킹이나 저장함에서 골라요" },
  ];

  return (
    <>
      <SheetTitle onBack={onBack}>새 로드맵</SheetTitle>
      <NameField value={name} onChange={setName} />
      <p className="text-muted pt-1.5 text-[13px] font-semibold" id="roadmap-source">
        어디서 시작할까요?
      </p>
      <div role="radiogroup" aria-labelledby="roadmap-source" className="flex flex-col gap-2.5">
        {options.map((option) => (
          <RadioRow
            key={option.id}
            on={option.id === source}
            label={option.label}
            sub={option.sub}
            onClick={() => setSource(option.id)}
          />
        ))}
      </div>
      {taken && <ErrorText>같은 이름의 로드맵이 있어요.</ErrorText>}
      {create.error && <ErrorText>{errorMessage(create.error)}</ErrorText>}
      <Button
        onClick={submit}
        disabled={!typed || taken || create.isPending}
        className="mt-1.5 text-[16.5px]"
      >
        만들기
      </Button>
    </>
  );
}

/** 하나를 고르는 줄: 동그라미, 이름, 설명. */
function RadioRow({
  on,
  label,
  sub,
  onClick,
}: {
  on: boolean;
  label: string;
  sub: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={cn(
        "flex min-h-[60px] items-center gap-3 rounded-[14px] border-[1.5px] px-4 py-2 text-left transition-colors duration-200",
        on ? "border-primary bg-primary-soft" : "border-line bg-white",
      )}
    >
      <RadioDot on={on} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={cn("text-[15.5px] font-bold", on && "text-primary-deep")}>{label}</span>
        <span className="text-muted text-[12.5px]">{sub}</span>
      </span>
    </button>
  );
}

function RadioDot({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-5 flex-none rounded-full bg-white",
        on ? "border-primary border-[6px]" : "border-line-strong border-2",
      )}
    />
  );
}

/** 로드맵 이름을 저장한다. 새 이름을 받아 온 뒤에 onDone을 부른다. */
function useRename(roadmap: RoadmapBrief, onDone: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => roadmapApi.rename(roadmap.id, name),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.roadmap }),
        client.invalidateQueries({ queryKey: queryKeys.shareSettings }),
      ]);
      onDone();
    },
  });
}

/** 로드맵 이름 바꾸기. */
export function RenameRoadmap({
  roadmap,
  onBack,
  onClose,
}: {
  roadmap: RoadmapBrief;
  /** 로드맵 목록으로 돌아간다 */
  onBack: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(roadmap.name);
  const rename = useRename(roadmap, onClose);
  return (
    <>
      <SheetTitle onBack={onBack}>이름 변경</SheetTitle>
      <NameField value={name} onChange={setName} />
      {rename.error && <ErrorText>{errorMessage(rename.error)}</ErrorText>}
      <Button
        onClick={() => rename.mutate(name.trim())}
        disabled={!name.trim() || rename.isPending}
        className="mt-1.5 text-[16.5px]"
      >
        저장
      </Button>
    </>
  );
}

/** 목록의 한 줄에서 바로 이름을 고치는 칸. 엔터나 저장을 누르면 저장하고, Esc나 ✕를 누르면 그만둔다. */
function RenameRow({ roadmap, onClose }: { roadmap: RoadmapBrief; onClose: () => void }) {
  const [name, setName] = useState(roadmap.name);
  const rename = useRename(roadmap, onClose);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []); // 바로 적을 수 있게 글자를 골라 둔다
  const typed = name.trim();
  return (
    <div className="flex flex-col gap-1.5">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!typed || rename.isPending) return;
          if (typed === roadmap.name) onClose();
          else rename.mutate(typed);
        }}
        onKeyDown={(event) => {
          // 한글을 조합하는 중의 Esc는 조합만 끝낸다
          if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
          event.stopPropagation(); // 시트까지 닫히지 않게 한다
          onClose();
        }}
        className="border-primary flex min-h-16 items-center rounded-[14px] border-[1.5px] bg-white pr-1.5 pl-4"
      >
        <input
          ref={input}
          value={name}
          maxLength={NAME_MAX}
          onChange={(event) => setName(event.target.value)}
          aria-label="로드맵 이름"
          className="min-w-0 flex-1 bg-transparent text-base font-extrabold outline-none"
        />
        <button
          type="submit"
          disabled={!typed || rename.isPending}
          className="text-primary disabled:text-hint min-h-11 flex-none px-2.5 text-[14.5px] font-bold transition-opacity duration-150 active:opacity-60"
        >
          저장
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="이름 변경 그만두기"
          className="text-muted flex size-10 flex-none items-center justify-center text-[15px]"
        >
          ✕
        </button>
      </form>
      {rename.error && <ErrorText>{errorMessage(rename.error)}</ErrorText>}
    </div>
  );
}

/** 4f-5 공개할 로드맵 고르기. 고른 로드맵이 대표가 된다. ⋯를 누르면 그 줄에서 바로 이름을 바꾼다. */
export function PickMainSheet({
  roadmaps,
  pending,
  onPick,
  onClose,
}: {
  roadmaps: RoadmapBrief[];
  pending: boolean;
  onPick: (id: number) => void;
  onClose: () => void;
}) {
  const main = roadmaps.find((roadmap) => roadmap.main);
  const [picked, setPicked] = useState(main?.id ?? null);
  const [renaming, setRenaming] = useState<number | null>(null);
  const chosen = roadmaps.find((roadmap) => roadmap.id === picked);
  return (
    <BottomSheet label="어떤 로드맵을 공개할까요?" onClose={onClose}>
      <div className="flex flex-col gap-1 pt-1.5 pb-0.5">
        <h2 className="text-xl font-extrabold tracking-[-0.02em]">어떤 로드맵을 공개할까요?</h2>
        <p className="text-muted text-[13.5px]">고른 로드맵이 대표 로드맵이 돼요</p>
      </div>
      <div role="radiogroup" aria-label="공개할 로드맵" className="flex flex-col gap-2.5">
        {roadmaps.map((roadmap) => {
          const on = roadmap.id === picked;
          if (roadmap.id === renaming) {
            return (
              <RenameRow key={roadmap.id} roadmap={roadmap} onClose={() => setRenaming(null)} />
            );
          }
          return (
            <div
              key={roadmap.id}
              className={cn(
                "flex min-h-16 items-center rounded-[14px] border-[1.5px] pr-1.5 transition-colors duration-200",
                on ? "border-primary bg-primary-soft" : "border-line bg-white",
              )}
            >
              <button
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPicked(roadmap.id)}
                className="flex min-w-0 flex-1 items-center gap-3 self-stretch py-2 pl-4 text-left"
              >
                <RadioDot on={on} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-1.5">
                    <span className={cn("truncate font-extrabold", on && "text-primary-deep")}>
                      {roadmap.name}
                    </span>
                    {roadmap.main && <MainTag />}
                  </span>
                  <span className="text-muted truncate text-[13px]">{roadmapSub(roadmap)}</span>
                </span>
              </button>
              <button
                type="button"
                aria-label={`${roadmap.name} 이름 변경`}
                onClick={() => setRenaming(roadmap.id)}
                className="text-muted flex size-11 flex-none items-center justify-center text-lg font-extrabold transition-opacity duration-150 active:opacity-60"
              >
                <span aria-hidden="true">⋯</span>
              </button>
            </div>
          );
        })}
      </div>
      <Button
        onClick={() => chosen && onPick(chosen.id)}
        disabled={!chosen || chosen.main || pending || renaming !== null}
        className="text-[16.5px]"
      >
        {chosen && `${withRo(chosen.name)} 바꾸기`}
      </Button>
    </BottomSheet>
  );
}

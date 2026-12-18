"use client";
import { useId, useState } from "react";
import type { Lane } from "@/components/ui";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { CloseIcon } from "@/components/ui/icons";
import type { Recommend } from "@/types/seniors";
import { cn } from "@/utils/cn";

/** 조언 한 줄의 글자 수와 추천 수 (서버 app/rules/seniors.py의 WORD_MAX, PICKS_MAX와 같다) */
const ADVICE_MAX = 40;
const PICKS_MAX = 3;

/** 고를 때 보여줄 종류 순서와 이름 */
const KINDS: { lane: Lane; label: string }[] = [
  { lane: "교과", label: "교과" },
  { lane: "비교과", label: "비교과" },
  { lane: "자격증", label: "자격증" },
  { lane: "교외", label: "교외 활동" },
];

export const pickKey = (pick: Recommend) => `${pick.lane}-${pick.name}`;
const termName = (pick: Recommend) => `${pick.year}학년 ${pick.term}학기`;
const squash = (text: string) => text.replace(/\s/g, "").toLowerCase();

const fieldHead = "text-muted flex justify-between text-[13px] font-semibold";

/** 4f 후배에게 한마디: 조언 한 줄. 줄을 바꾸지 않는다. */
export function AdviceField({
  value,
  error,
  onChange,
}: {
  value: string;
  /** 비운 채 저장했을 때의 안내 */
  error?: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2 pt-3.5 pb-4">
      <div className={fieldHead}>
        <label htmlFor={id}>
          조언 한 줄
          <span aria-hidden="true" className="text-danger">
            {" "}
            *
          </span>
        </label>
        <span className="font-medium tabular-nums">
          {value.length} / {ADVICE_MAX}
        </span>
      </div>
      <textarea
        id={id}
        rows={1}
        value={value}
        maxLength={ADVICE_MAX}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
        onChange={(event) => onChange(event.target.value.replace(/\s*\n\s*/g, " "))}
        className={cn(
          "field-sizing-content min-h-12 w-full resize-none rounded-xl border-2 px-3 py-[10px] text-base leading-[1.45] font-semibold break-keep transition-colors duration-200 outline-none",
          error
            ? "border-danger bg-white"
            : "bg-surface focus:border-primary border-transparent focus:bg-white",
        )}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-danger text-[13px] font-semibold">
          {error}
        </p>
      )}
    </div>
  );
}

/** 4f 후배에게 한마디: 추천 과목·활동 세 개까지. 고르기는 시트에서 한다 (4f-7). */
export function PicksField({
  picks,
  canAdd,
  onAdd,
  onRemove,
}: {
  picks: Recommend[];
  /** 고를 수 있는 것이 있는지 */
  canAdd: boolean;
  onAdd: () => void;
  onRemove: (pick: Recommend) => void;
}) {
  return (
    <div className="border-surface-2 flex flex-col gap-2 border-t pt-3.5 pb-4">
      <div className={fieldHead}>
        <span>
          추천 과목·활동 <span className="font-medium">선택</span>
        </span>
        <span className="font-medium tabular-nums">
          {picks.length} / {PICKS_MAX}
        </span>
      </div>
      {picks.length > 0 && (
        <ul className="flex flex-col gap-2">
          {picks.map((pick) => (
            <li
              key={pickKey(pick)}
              className="bg-surface flex min-h-[52px] items-center gap-2 rounded-xl pr-1 pl-3.5"
            >
              <span className="min-w-0 flex-1 text-[15.5px] font-semibold break-keep">
                {pick.name}
              </span>
              <span className="text-muted flex-none text-[13px]">{termName(pick)}</span>
              <button
                type="button"
                aria-label={`${pick.name} 추천 빼기`}
                onClick={() => onRemove(pick)}
                className="text-muted flex size-10 flex-none items-center justify-center"
              >
                <CloseIcon size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {canAdd && picks.length < PICKS_MAX && (
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={onAdd}
          className="text-primary-strong h-10 self-start text-[15px] font-bold transition-opacity duration-150 active:opacity-60"
        >
          + 과목·활동 고르기
        </button>
      )}
    </div>
  );
}

/**
 * 4f-7 추천할 과목·활동: 이미 한 것만 최근 학기부터 보여주고 세 개까지 고른다.
 * 종류로 나눠 보다가, 검색하면 종류와 상관없이 찾는다.
 */
export function PicksSheet({
  candidates,
  initial,
  onPick,
  onClose,
}: {
  candidates: Recommend[];
  initial: Recommend[];
  onPick: (picks: Recommend[]) => void;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState<Recommend[]>(initial);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Lane>(
    () => KINDS.find((k) => candidates.some((c) => c.lane === k.lane))?.lane ?? "교과",
  );
  const key = squash(query);
  const shown = candidates.filter((c) => (key ? squash(c.name).includes(key) : c.lane === kind));
  // 학기마다 묶는다. candidates가 최근 학기부터 와서 그 순서를 그대로 쓴다
  const groups: { term: string; items: Recommend[] }[] = [];
  for (const pick of shown) {
    const term = termName(pick);
    const last = groups.at(-1);
    if (last?.term === term) last.items.push(pick);
    else groups.push({ term, items: [pick] });
  }
  const full = chosen.length >= PICKS_MAX;
  const isOn = (pick: Recommend) => chosen.some((c) => pickKey(c) === pickKey(pick));
  const toggle = (pick: Recommend) =>
    setChosen((list) =>
      list.some((c) => pickKey(c) === pickKey(pick))
        ? list.filter((c) => pickKey(c) !== pickKey(pick))
        : list.length < PICKS_MAX
          ? [...list, pick]
          : list,
    );

  return (
    <BottomSheet
      label="추천할 과목·활동"
      onClose={onClose}
      wide
      className="flex h-[min(740px,86dvh)] flex-col"
    >
      <div className="flex flex-none items-center justify-between pt-1.5 pr-2 pb-1 pl-5">
        <h2 className="text-xl font-extrabold tracking-[-0.02em]">
          추천할 과목·활동
          <span className="text-muted pl-2 text-sm font-semibold tracking-normal tabular-nums">
            {chosen.length} / {PICKS_MAX}
          </span>
        </h2>
        <button
          type="button"
          aria-label="닫기"
          onClick={onClose}
          className="flex size-11 items-center justify-center"
        >
          <CloseIcon size={22} />
        </button>
      </div>
      <div className="flex-none px-4">
        <input
          type="search"
          aria-label="과목·활동 검색"
          placeholder="과목명, 활동 이름"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="bg-surface placeholder:text-hint h-[46px] w-full rounded-xl px-3.5 text-base outline-none"
        />
      </div>
      {!key && (
        <div role="group" aria-label="종류" className="flex flex-none gap-1.5 px-4 pt-3 pb-2">
          {KINDS.map(({ lane, label }) => {
            const on = lane === kind;
            const count = candidates.filter((c) => c.lane === lane).length;
            return (
              <button
                key={lane}
                type="button"
                aria-pressed={on}
                onClick={() => setKind(lane)}
                className={cn(
                  "press flex h-9 flex-none items-center gap-1 rounded-full px-3 text-[13.5px] font-bold",
                  on ? "bg-ink text-white" : "bg-surface text-body",
                )}
              >
                {label}
                <span
                  className={cn("font-semibold tabular-nums", on ? "text-white" : "text-muted")}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div
        role="group"
        aria-label="추천할 과목·활동"
        tabIndex={0}
        className={cn(
          "border-surface-2 min-h-0 flex-1 overflow-y-auto overscroll-contain border-t px-2 pb-3",
          key && "mt-3",
        )}
      >
        {groups.map((group) => (
          <div key={group.term}>
            <div className="text-muted sticky top-0 z-[1] bg-white px-3 pt-3.5 pb-1.5 text-[13px] font-bold">
              {group.term}
            </div>
            {group.items.map((pick) => {
              const on = isOn(pick);
              const off = full && !on;
              return (
                <button
                  key={pickKey(pick)}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  aria-disabled={off}
                  onClick={() => toggle(pick)}
                  className={cn(
                    "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-200",
                    on && "bg-primary-soft",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-[22px] flex-none items-center justify-center rounded-[7px] border-2 transition-colors duration-200",
                      on
                        ? "border-primary bg-primary text-white"
                        : off
                          ? "border-line bg-surface-2"
                          : "border-line-strong bg-white",
                    )}
                  >
                    {on && (
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M5 12.5l4.5 4.5L19 7.5"
                          stroke="currentColor"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </span>
                  <span
                    className={cn(
                      "min-w-0 flex-1 text-[15.5px] leading-[1.4] break-keep",
                      on ? "text-primary-deep font-bold" : "font-semibold",
                      off && "text-hint",
                    )}
                  >
                    {pick.name}
                  </span>
                  {key && (
                    <span className="text-muted flex-none text-[13px]">
                      {KINDS.find((k) => k.lane === pick.lane)?.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
        {groups.length === 0 && (
          <p className="text-muted py-[72px] text-center text-[15px]">찾는 이름이 없어요</p>
        )}
      </div>
      <div className="border-surface-2 flex flex-none flex-col gap-2.5 border-t px-4 pt-3 pb-[30px]">
        {chosen.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {chosen.map((pick) => (
              <li
                key={pickKey(pick)}
                className="bg-surface flex h-[34px] max-w-full items-center rounded-[10px] pl-3 text-[13.5px] font-bold"
              >
                <span className="min-w-0 truncate">{pick.name}</span>
                <button
                  type="button"
                  aria-label={`${pick.name} 빼기`}
                  onClick={() => toggle(pick)}
                  className="text-muted flex h-[34px] w-8 flex-none items-center justify-center"
                >
                  <CloseIcon size={12} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          disabled={chosen.length === 0}
          onClick={() => onPick(chosen)}
          className="bg-primary disabled:bg-surface-2 disabled:text-muted press h-14 w-full rounded-2xl text-[16.5px] font-bold text-white"
        >
          {chosen.length > 0 ? `${chosen.length}개 고르기` : "고르기"}
        </button>
      </div>
    </BottomSheet>
  );
}

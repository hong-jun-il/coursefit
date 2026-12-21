"use client";

import { useId, useState } from "react";
import { CloseIcon } from "@/components/ui/icons";
import type { LiberalCourse } from "@/types/admin";
import { cn } from "@/utils/cn";
import { CheckIcon } from "../components/icons";
import { Modal, ModalButtons } from "../components/Modal";
import { TextButton } from "../components/parts";
import { Picker } from "../components/Picker";

const CREDITS = [1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: `${n}학점` }));
const COLUMNS = "grid grid-cols-[minmax(0,1fr)_92px_64px_28px] items-center gap-2.5";

/** 줄마다 붙이는 번호. 이름을 고치는 동안에도 같은 줄로 알아보게 한다 */
type Row = LiberalCourse & { id: number };

/** 교양필수 과목 (시안 A1-2-2). onSave가 없으면 보기만 한다. */
export function CoursesDialog({
  title,
  courses,
  onSave,
  onClose,
}: {
  title: string;
  courses: LiberalCourse[];
  onSave?: (courses: LiberalCourse[]) => void;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<Row[]>(() => courses.map((c, id) => ({ ...c, id })));
  const [nextId, setNextId] = useState(courses.length);
  const [checked, setChecked] = useState(false);
  const group = useId();
  const total = rows.reduce((sum, row) => sum + row.credits, 0);
  const names = rows.map((row) => row.name.trim());
  const wrong = (row: Row) =>
    !row.name.trim() || names.filter((name) => name === row.name.trim()).length > 1;
  const edit = (id: number, changes: Partial<LiberalCourse>) =>
    setRows(rows.map((row) => (row.id === id ? { ...row, ...changes } : row)));
  const save = () => {
    setChecked(true);
    if (rows.some(wrong)) return;
    onSave?.(
      rows.map(({ name, credits, bulk, alt }) => ({ name: name.trim(), credits, bulk, alt })),
    );
  };

  return (
    <Modal title={title} width={620} onClose={onClose}>
      <div className="bg-surface flex flex-col gap-2 rounded-[14px] p-3.5">
        <div className={cn(COLUMNS, "text-muted text-[12.5px] font-bold")}>
          <span>과목</span>
          <span>학점</span>
          <span>일괄 신청</span>
        </div>
        {rows.map((row) => (
          <div key={row.id} className={COLUMNS}>
            <div
              className={cn(
                "flex min-h-[46px] flex-col justify-center rounded-[10px] border bg-white px-[11px] py-1.5 transition-colors duration-200",
                onSave && "focus-within:border-primary",
                checked && wrong(row) ? "border-danger" : "border-line-chip",
              )}
            >
              {onSave ? (
                <input
                  aria-label="과목 이름"
                  aria-invalid={checked && wrong(row)}
                  autoFocus={row.name === "" && row.id >= courses.length}
                  value={row.name}
                  maxLength={120}
                  onChange={(event) => edit(row.id, { name: event.target.value })}
                  className="w-full bg-transparent text-base font-bold outline-none sm:text-[15px]"
                />
              ) : (
                <span className="text-[15px] font-bold">{row.name}</span>
              )}
              {row.alt && (
                <span className="text-muted text-[13.5px]">상상력인재학부 · {row.alt}</span>
              )}
            </div>
            {onSave ? (
              <Picker
                label={`${row.name || "과목"} 학점`}
                size="field"
                value={row.credits}
                groups={[{ items: CREDITS }]}
                onChange={(credits) => edit(row.id, { credits })}
              />
            ) : (
              <span className="px-3 text-[14.5px] font-semibold">{row.credits}학점</span>
            )}
            {onSave ? (
              <button
                type="button"
                role="switch"
                aria-checked={row.bulk}
                aria-label={`${row.name || "과목"} 일괄 신청`}
                aria-describedby={group}
                onClick={() => edit(row.id, { bulk: !row.bulk })}
                className={cn(
                  "relative h-[26px] w-11 rounded-full transition-colors duration-200",
                  row.bulk ? "bg-primary" : "bg-switch-off",
                )}
              >
                <span
                  className={cn(
                    "absolute top-[3px] left-[3px] size-5 rounded-full bg-white transition-[translate] duration-200",
                    row.bulk && "translate-x-[18px]",
                  )}
                />
              </button>
            ) : (
              <span className="flex w-11 justify-center">
                {row.bulk && <CheckIcon className="text-primary" />}
                <span className="sr-only">{row.bulk ? "일괄 신청" : "직접 신청"}</span>
              </span>
            )}
            {onSave && (
              <button
                type="button"
                aria-label={`${row.name || "과목"} 빼기`}
                onClick={() => setRows(rows.filter((other) => other.id !== row.id))}
                className="text-muted press flex size-7 items-center justify-center rounded-lg"
              >
                <CloseIcon size={16} />
              </button>
            )}
          </div>
        ))}
        <div className="flex min-h-7 items-center justify-between pt-1">
          {onSave ? (
            <TextButton
              className="text-sm"
              onClick={() => {
                setRows([...rows, { id: nextId, name: "", credits: 3, bulk: false, alt: null }]);
                setNextId(nextId + 1);
              }}
            >
              + 과목 추가
            </TextButton>
          ) : (
            <span />
          )}
          <span id={group} className="text-[15px] font-extrabold tabular-nums">
            {rows.length}과목 · {total}학점
          </span>
        </div>
      </div>
      {onSave ? (
        <ModalButtons confirm="저장" onConfirm={save} onCancel={onClose} />
      ) : (
        <button
          type="button"
          onClick={onClose}
          className="bg-surface press mt-5 h-[52px] rounded-xl text-[15.5px] font-bold"
        >
          닫기
        </button>
      )}
    </Modal>
  );
}

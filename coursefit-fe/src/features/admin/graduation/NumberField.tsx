"use client";

import { useState } from "react";
import { cn } from "@/utils/cn";

const toNumber = (text: string) => (text === "" || text === "." ? null : Number(text));

/** 숫자 한 칸과 단위 (시안 A1-2). 비어 있을 수 있고, 적용하려는데 비어 있으면 빨갛게 보인다. max보다 큰 수를 적으면 max가 된다. */
export function NumberField({
  label,
  unit,
  value,
  onChange,
  max,
  decimal = false,
  checked,
}: {
  label: string;
  unit: string;
  value: number | null;
  onChange: (value: number | null) => void;
  max: number;
  /** 소수 첫째 자리까지 적는지 (평점) */
  decimal?: boolean;
  /** 비어 있는 칸을 알릴지 */
  checked: boolean;
}) {
  const plain = value === null ? "" : decimal ? value.toFixed(1) : String(value);
  // "2."처럼 적는 도중의 글자를 지우지 않으려고 글자를 따로 들고 있다. 밖에서 값이 바뀌면 그 값을 보인다
  const [typed, setTyped] = useState(plain);
  const shown = toNumber(typed) === value ? typed : plain;
  const missing = checked && value === null;
  return (
    <label
      className={cn(
        "flex h-[34px] min-w-0 flex-1 items-center gap-1.5 rounded-lg border bg-white px-[11px] transition-colors duration-200",
        "focus-within:border-primary",
        missing ? "border-danger" : "border-line-chip",
      )}
    >
      <input
        inputMode={decimal ? "decimal" : "numeric"}
        aria-label={label}
        aria-invalid={missing}
        value={shown}
        maxLength={decimal ? 3 : 4}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const text = event.target.value;
          if (!(decimal ? /^\d?(\.\d?)?$/ : /^\d*$/).test(text)) return;
          const next = (toNumber(text) ?? 0) > max ? String(max) : text;
          setTyped(next);
          onChange(toNumber(next));
        }}
        className="w-full min-w-0 bg-transparent text-base font-bold tabular-nums outline-none sm:text-[15px]"
      />
      <span className="text-muted flex-none text-[12.5px] font-semibold">{unit}</span>
    </label>
  );
}

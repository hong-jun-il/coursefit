import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

/** 검색하거나 이름을 적는 칸. */
export function SearchBox({
  label,
  value,
  onChange,
}: {
  /** 칸이 비어 있을 때 보이는 안내이자 화면 낭독기가 읽는 이름 */
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      type="search"
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      maxLength={40}
      className="bg-surface placeholder:text-muted focus:border-primary mx-4 mt-2.5 h-12 flex-none rounded-xl border-2 border-transparent px-3.5 text-[15.5px] font-semibold transition-colors duration-200 outline-none placeholder:text-[14.5px] placeholder:font-normal focus:bg-white"
    />
  );
}

/** 목록 위의 작은 제목. 옆에 짧은 표시를 둘 수 있다. */
export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 pt-4 pb-1.5">
      <h3 className="text-muted text-[13.5px] font-bold">{children}</h3>
      {aside}
    </div>
  );
}

const ACTION = "flex h-11 flex-none items-center rounded-xl text-[13.5px] font-bold";

/** 담기 / 담음 ✓ 버튼. 담은 것을 다시 누르면 뺀다 (onClick이 없으면 누를 수 없다). */
export function AddButton({
  added,
  name,
  disabled,
  onClick,
}: {
  added: boolean;
  /** 화면 낭독기가 읽을 대상 이름 */
  name: string;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={added}
      aria-label={`${name} ${added ? "빼기" : "담기"}`}
      disabled={disabled || !onClick}
      onClick={onClick}
      className={cn(
        ACTION,
        "transition-[color,background-color,scale] duration-200 active:scale-[0.96] disabled:active:scale-100",
        added ? "bg-primary px-3.5 text-white" : "bg-primary-soft text-primary-strong px-4",
      )}
    >
      {added ? "담음 ✓" : "담기"}
    </button>
  );
}

/** 목록의 한 줄: 이름, 그 아래 설명, 오른쪽에 버튼이나 상태 글자. */
export function OptionRow({
  name,
  detail,
  muted,
  children,
}: {
  name: string;
  detail?: string | null;
  /** 담을 수 없는 줄은 이름을 흐리게 한다 */
  muted?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="border-surface-2 flex min-h-[60px] items-center gap-3 border-t py-2 first:border-t-0">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={cn("text-[15px] font-bold", muted && "text-muted")}>{name}</span>
        {detail && <span className="text-muted text-[12.5px]">{detail}</span>}
      </span>
      {children}
    </li>
  );
}

/** 버튼 자리에 놓는 상태 글자 ("이미 들었어요" 등). */
export function StateText({ children }: { children: ReactNode }) {
  return <span className="text-muted flex-none text-[12.5px] font-semibold">{children}</span>;
}

/** 목록에 없는 것을 적은 이름 그대로 담는 버튼. */
export function DirectInput({
  name,
  disabled,
  onClick,
}: {
  name: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="border-line-strong flex min-h-14 w-full items-center gap-2.5 rounded-[14px] border-[1.5px] border-dashed px-3.5 text-left transition-opacity duration-150 active:opacity-60 disabled:opacity-50"
    >
      <span aria-hidden="true" className="text-primary text-lg font-bold">
        +
      </span>
      <span className="text-primary-strong min-w-0 flex-1 text-[14.5px] font-bold break-words">
        &quot;{name}&quot; 그대로 직접 입력해서 담기
      </span>
    </button>
  );
}

/** 탭 맨 아래의 작은 안내 글. */
export function Hint({ children }: { children: ReactNode }) {
  return <p className="text-muted pt-2.5 text-[12.5px] leading-normal">{children}</p>;
}

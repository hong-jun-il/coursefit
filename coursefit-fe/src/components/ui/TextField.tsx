import type { InputHTMLAttributes, ReactNode } from "react";
import { useId } from "react";
import { cn } from "@/utils/cn";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  /** 이름 오른쪽에 작게 적는 조건 (예: 8자 이상) */
  hint?: string;
  error?: string | null;
  /** 이 칸이 틀렸지만 까닭은 다른 칸 아래에 적을 때 (예: 이메일과 비밀번호를 함께 틀렸을 때) */
  invalid?: boolean;
  /** 입력칸 오른쪽에 붙는 버튼 (예: 비밀번호 보기) */
  trailing?: ReactNode;
};

export function TextField({
  label,
  hint,
  error,
  invalid = Boolean(error),
  trailing,
  className,
  ...rest
}: Props) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={id}
        className="text-muted flex items-baseline justify-between text-sm font-semibold"
      >
        {label}
        {hint && <span className="text-[13px]">{hint}</span>}
      </label>
      <div
        className={cn(
          "bg-surface focus-within:border-primary flex h-14 items-center gap-2 rounded-[14px] border-2 px-4 transition-colors duration-200 focus-within:bg-white",
          invalid ? "border-danger bg-white" : "border-transparent",
        )}
      >
        <input
          id={id}
          aria-invalid={invalid}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(
            "placeholder:text-hint min-w-0 flex-1 bg-transparent text-[17px] font-semibold outline-none placeholder:font-normal",
            className,
          )}
          {...rest}
        />
        {trailing}
      </div>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-danger text-[13.5px] leading-normal font-semibold"
        >
          {error}
        </p>
      )}
    </div>
  );
}

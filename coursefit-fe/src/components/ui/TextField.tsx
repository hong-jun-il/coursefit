import type { InputHTMLAttributes, ReactNode } from "react";
import { useId } from "react";
import { cn } from "@/utils/cn";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string | null;
  /** 입력칸 오른쪽에 붙는 버튼 (예: 비밀번호 보기) */
  trailing?: ReactNode;
};

export function TextField({ label, error, trailing, className, ...rest }: Props) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-muted text-sm font-semibold">
        {label}
      </label>
      <div
        className={cn(
          "bg-surface focus-within:border-primary flex h-14 items-center gap-2 rounded-[14px] border-2 px-4 transition-colors duration-200 focus-within:bg-white",
          error ? "border-danger bg-white" : "border-transparent",
        )}
      >
        <input
          id={id}
          aria-invalid={Boolean(error)}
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
          className="text-danger-strong text-[13.5px] leading-normal font-semibold"
        >
          {error}
        </p>
      )}
    </div>
  );
}

import type { InputHTMLAttributes } from "react";
import { useId } from "react";
import { cn } from "@/utils/cn";

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string | null };

export function TextField({ label, error, className, ...rest }: Props) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-muted text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(
          "bg-surface placeholder:text-hint focus:border-primary h-14 rounded-[14px] border-2 px-4 text-[17px] font-semibold outline-none placeholder:font-normal focus:bg-white",
          error ? "border-danger" : "border-transparent",
          className,
        )}
        {...rest}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-danger text-[13px]">
          {error}
        </p>
      )}
    </div>
  );
}

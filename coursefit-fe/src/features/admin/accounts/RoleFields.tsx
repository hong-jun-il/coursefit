"use client";

import { useId } from "react";
import type { AdminRole, RoleInput } from "@/types/admin";
import { RadioRows } from "../components/Modal";
import { ROLE_NAMES } from "../components/parts";
import { Picker } from "../components/Picker";

const ROLES = (Object.keys(ROLE_NAMES) as AdminRole[]).map((value) => ({
  value,
  label: ROLE_NAMES[value],
}));

/** 역할을 고르고, 단과대 관리자면 맡을 단과대도 고른다 (시안 A11-1). */
export function RoleFields({
  value,
  colleges,
  onChange,
}: {
  value: RoleInput;
  colleges: string[];
  onChange: (value: RoleInput) => void;
}) {
  const name = useId();
  return (
    <>
      <FieldGroup label="역할">
        <RadioRows
          tall
          label="역할"
          name={name}
          value={value.role}
          options={ROLES}
          onChange={(role) =>
            onChange({ role, college: role === "college" ? (value.college ?? colleges[0]) : null })
          }
        />
      </FieldGroup>
      {value.role === "college" && (
        <FieldGroup label="담당 단과대">
          <Picker
            label="담당 단과대"
            size="lg"
            value={value.college}
            groups={[{ items: colleges.map((c) => ({ value: c as string | null, label: c })) }]}
            onChange={(college) => onChange({ role: "college", college })}
          />
        </FieldGroup>
      )}
    </>
  );
}

/** 이름이 위에 붙은 칸 하나. */
export function FieldGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-muted text-[13.5px] font-bold">{label}</span>
      {children}
    </div>
  );
}

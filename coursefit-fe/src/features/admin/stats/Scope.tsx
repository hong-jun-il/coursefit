"use client";

import type { ReactNode } from "react";
import type { StatsOptions } from "@/types/admin";
import type { Params, StatsFilter } from "../api";
import { useAdmin } from "../components/AdminFrame";
import { LockedChoice, Picker } from "../components/Picker";

export const cohortName = (cohort: number) => `${cohort % 100}학번`;

/** 어느 학번과 단과대를 볼지 고르는 칸. 두 탭이 함께 쓰고, 그 옆의 칸은 탭마다 다르다. */
export function Scope({
  options,
  filter,
  onChange,
  children,
}: {
  options: StatsOptions;
  filter: StatsFilter;
  onChange: (changes: Params) => void;
  children?: ReactNode;
}) {
  const me = useAdmin();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Picker
        label="학번"
        value={filter.cohort}
        groups={[
          {
            items: [
              { value: null as number | null, label: "전체 학번" },
              ...options.cohorts.map((c) => ({ value: c as number | null, label: cohortName(c) })),
            ],
          },
        ]}
        onChange={(cohort) => onChange({ cohort })}
      />
      {me.college ? (
        <LockedChoice>{me.college}</LockedChoice>
      ) : (
        <Picker
          label="단과대"
          value={filter.college}
          groups={[
            {
              items: [
                { value: null as string | null, label: "전체 단과대" },
                ...options.colleges.map((c) => ({ value: c.name as string | null, label: c.name })),
              ],
            },
          ]}
          onChange={(college) => onChange({ college, division: null, unit: null })}
        />
      )}
      {children}
    </div>
  );
}

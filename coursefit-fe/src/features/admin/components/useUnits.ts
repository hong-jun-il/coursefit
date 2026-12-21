"use client";

import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import type { College } from "@/types/admin";
import { adminApi } from "../api";

/** 고를 수 있는 단과대·학부·트랙. 단과대 관리자에게는 맡은 단과대만 온다. 앱을 새로 배포할 때만 바뀐다. */
export function useUnits() {
  return useQuery({
    queryKey: queryKeys.adminUnits,
    queryFn: adminApi.units,
    staleTime: Infinity,
  });
}

export const unitsOf = (college: College) => college.divisions.flatMap((d) => d.units);

/** 트랙이 들어 있는 단과대와 학부 */
export function placeOf(colleges: College[], unitId: string | null) {
  for (const college of colleges) {
    for (const division of college.divisions) {
      const unit = division.units.find((u) => u.id === unitId);
      if (unit) return { college, division, unit };
    }
  }
  return null;
}

/** 트랙을 고르는 칸의 목록. 학부마다 묶는다 */
export const unitGroups = (college: College) =>
  college.divisions.map((d) => ({
    label: d.name === d.units[0]?.name ? undefined : d.name,
    items: d.units.map((u) => ({ value: u.id, label: u.name })),
  }));

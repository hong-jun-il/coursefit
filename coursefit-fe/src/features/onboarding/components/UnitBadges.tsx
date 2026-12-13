import { Chip } from "@/components/ui";
import type { Unit } from "@/types/onboarding";

/** 트랙을 고를 때 알아야 하는 선발 조건. */
export function UnitBadges({ unit }: { unit: Unit }) {
  if (unit.restriction !== "quota30") return null;
  return (
    <span className="mt-1.5 flex flex-wrap gap-1.5">
      <Chip tone="warn" size="sm">
        2트랙은 주·야별 30% 이내 선발
      </Chip>
    </span>
  );
}

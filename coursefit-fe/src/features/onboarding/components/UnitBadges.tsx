import { Chip } from "@/components/ui";
import type { Unit } from "@/types/onboarding";

/** 트랙을 고를 때 알아야 하는 조건과 명칭 변경 안내. */
export function UnitBadges({ unit }: { unit: Unit }) {
  if (!unit.restriction && !unit.change_2027) return null;
  return (
    <span className="mt-1.5 flex flex-wrap gap-1.5">
      {unit.restriction === "quota30" && (
        <Chip tone="warn" size="sm">
          2트랙은 주·야별 30% 이내 선발
        </Chip>
      )}
      {unit.restriction === "cs_condition" && (
        <Chip tone="warn" size="sm">
          컴퓨터공학부 트랙 · 선택 조건이 있을 수 있어요
        </Chip>
      )}
      {unit.change_2027 && (
        <Chip tone="neutral" size="sm">
          {unit.change_2027}
        </Chip>
      )}
    </span>
  );
}

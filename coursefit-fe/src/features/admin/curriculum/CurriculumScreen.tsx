"use client";

import { useQuery } from "@tanstack/react-query";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { useVisit } from "@/hooks/useVisit";
import { queryKeys } from "@/lib/queryKeys";
import { adminApi, type Params } from "../api";
import { useAdmin } from "../components/AdminFrame";
import { TabbedPage } from "../components/parts";
import { LockedChoice, Picker } from "../components/Picker";
import { useAddress } from "../components/useAddress";
import { useLeave } from "../components/useUnsaved";
import { placeOf, useUnits } from "../components/useUnits";
import { PlanBoard } from "./PlanBoard";

/**
 * 교육과정 (시안 A2). 학사팀의 편성표에 있는 과목을 학년·학기마다 필수나 추천으로 놓는다.
 * 저장하면 그 학번 학생이 로드맵을 새로 만들 때 쓰인다.
 */
export function CurriculumScreen() {
  const [params, address] = useAddress();
  const leave = useLeave();
  const visit = useVisit();
  const units = useUnits();
  const colleges = units.data?.colleges ?? [];
  const place = placeOf(colleges, params.get("unit"));
  const division = place?.division ?? colleges[0]?.divisions[0];
  const unit = place?.unit ?? division?.units[0];
  const cohort = Number(params.get("cohort")) || new Date().getFullYear();
  const view = useQuery({
    queryKey: queryKeys.adminCurriculum(unit?.id ?? "", cohort),
    queryFn: () => adminApi.curriculum(unit?.id ?? "", cohort),
    enabled: Boolean(unit),
  });
  const failed = units.error ?? view.error;

  return (
    <TabbedPage
      title="교육과정"
      bar={
        division &&
        unit && (
          <Pickers
            cohort={cohort}
            cohorts={view.data?.cohorts ?? [cohort]}
            division={division.name}
            unit={unit.id}
            onPick={(changes) => leave(() => address(changes))}
          />
        )
      }
    >
      {view.data ? (
        // 다른 트랙이나 학년도를 고르거나 다른 메뉴에 다녀오면 처음부터 다시 그린다
        <PlanBoard key={`${view.data.unit.id} ${view.data.cohort} ${visit}`} view={view.data} />
      ) : failed ? (
        <LoadError error={failed} />
      ) : (
        <Spinner />
      )}
    </TabbedPage>
  );
}

function Pickers({
  cohort,
  cohorts,
  division,
  unit,
  onPick,
}: {
  cohort: number;
  cohorts: number[];
  division: string;
  unit: string;
  onPick: (changes: Params) => void;
}) {
  const me = useAdmin();
  const colleges = useUnits().data?.colleges ?? [];
  const divisions = colleges.flatMap((c) => c.divisions);
  const units = divisions.find((d) => d.name === division)?.units ?? [];
  return (
    <div className="flex flex-wrap items-center gap-2">
      {me.college && <LockedChoice>{me.college}</LockedChoice>}
      <Picker
        label="학년도"
        value={cohort}
        groups={[{ items: cohorts.map((c) => ({ value: c, label: `${c}학년도` })) }]}
        onChange={(next) => onPick({ cohort: next })}
      />
      <Picker
        label="학부"
        searchable={!me.college}
        value={division}
        groups={colleges.map((c) => ({
          label: me.college ? undefined : c.name,
          items: c.divisions.map((d) => ({ value: d.name, label: d.name })),
        }))}
        onChange={(name) =>
          onPick({ unit: divisions.find((d) => d.name === name)?.units[0].id ?? null })
        }
      />
      {units.length > 1 && (
        <Picker
          label="트랙·학과"
          value={unit}
          groups={[{ items: units.map((u) => ({ value: u.id, label: u.name })) }]}
          onChange={(id) => onPick({ unit: id })}
        />
      )}
    </div>
  );
}

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useState, type ReactNode } from "react";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type { CertItem, Certification } from "@/types/admin";
import { adminApi } from "../api";
import { useAdmin } from "../components/AdminFrame";
import { HistoryDrawer } from "../components/HistoryDrawer";
import { Ask, Facts } from "../components/Modal";
import { HeadActions, HeadButton, Panel, Segment } from "../components/parts";
import { LockedChoice, Picker } from "../components/Picker";
import { useAddress } from "../components/useAddress";
import { placeOf, unitGroups, unitsOf, useUnits } from "../components/useUnits";
import { peopleLabel } from "../format";
import { CertDialog } from "./CertDialog";
import { StepNumber } from "./StepNumber";

type Side = "active" | "draft";
type Open = "edit" | "apply" | "history" | null;
const NOTHING: Certification = { required: [], optional: [], min: null };

/** 학부별 요건: 트랙의 졸업 인증 (시안 A1-3). 한 번에 트랙 하나만 보고 고친다. */
export function UnitRules() {
  const me = useAdmin();
  const [params, address] = useAddress();
  const units = useUnits();
  const colleges = units.data?.colleges ?? [];
  const place = placeOf(colleges, params.get("unit"));
  const college = place?.college ?? colleges[0];
  const unit = place?.unit ?? (college && unitsOf(college)[0]);

  if (!college || !unit) {
    return units.isError ? <LoadError error={units.error} /> : <Spinner />;
  }
  const pickers = (
    <>
      {me.college ? (
        <LockedChoice size="lg">{me.college}</LockedChoice>
      ) : (
        <Picker
          label="단과대"
          size="lg"
          value={college.name}
          groups={[{ items: colleges.map((c) => ({ value: c.name, label: c.name })) }]}
          onChange={(name) => {
            const next = colleges.find((c) => c.name === name);
            if (next) address({ unit: unitsOf(next)[0].id });
          }}
        />
      )}
      <Picker
        label="트랙·학과"
        size="lg"
        searchable
        value={unit.id}
        groups={unitGroups(college)}
        onChange={(id) => address({ unit: id })}
      />
    </>
  );
  return <Rules unitId={unit.id} unitName={unit.name} pickers={pickers} />;
}

function Rules({
  unitId,
  unitName,
  pickers,
}: {
  unitId: string;
  unitName: string;
  pickers: ReactNode;
}) {
  const client = useQueryClient();
  const key = queryKeys.adminCertification(unitId);
  const view = useQuery({ queryKey: key, queryFn: () => adminApi.certification(unitId) });
  const [open, setOpen] = useState<Open>(null);
  /** 적용 중인 것과 임시 저장한 것이 다 있을 때 "적용 중"을 고른 트랙. 다른 트랙을 고르면 임시 저장한 것부터 보인다 */
  const [seeing, setSeeing] = useState<string | null>(null);
  const { active, draft, version } = view.data ?? { active: null, draft: null, version: 0 };
  const side: Side = draft && !(active && seeing === unitId) ? "draft" : "active";
  const shown = side === "draft" ? draft : active;

  const done = async (message: string) => {
    await client.invalidateQueries({ queryKey: key });
    setOpen(null);
    setSeeing(null);
    toast(message);
  };
  const apply = useMutation({
    mutationFn: () => adminApi.applyCertification(unitId, version),
    onSuccess: () => done("적용했어요"),
    onError: (error) => {
      setOpen(null);
      toast(errorMessage(error));
    },
  });

  return (
    <>
      <HeadActions>
        {view.data && (
          <>
            <HeadButton onClick={() => setOpen("history")}>변경 이력</HeadButton>
            <HeadButton
              tone={side === "draft" ? "plain" : "primary"}
              onClick={() => setOpen("edit")}
            >
              {!shown ? "등록하기" : side === "active" && draft ? "이어서 작성" : "수정하기"}
            </HeadButton>
            {side === "draft" && (
              <HeadButton tone="primary" onClick={() => setOpen("apply")}>
                적용하기
              </HeadButton>
            )}
          </>
        )}
      </HeadActions>
      <div className="flex flex-wrap items-center gap-2">
        {pickers}
        {draft && (
          <span className="ml-auto">
            {active ? (
              <Segment
                label="기준 상태"
                value={side}
                onChange={(next) => setSeeing(next === "active" ? unitId : null)}
                options={[
                  { value: "active", label: "적용 중" },
                  { value: "draft", label: "임시 저장" },
                ]}
              />
            ) : (
              <span className="text-warn px-1 text-[15px] font-bold">임시 저장</span>
            )}
          </span>
        )}
      </div>
      {view.isError && <LoadError error={view.error} />}
      {view.isPending && <Spinner />}
      {view.data && <Requirements {...(shown ?? NOTHING)} />}
      <AnimatePresence>
        {open === "edit" && (
          <CertDialog
            key="edit"
            unitId={unitId}
            version={version}
            title={`${unitName} 졸업 인증`}
            start={draft ?? active ?? NOTHING}
            hasDraft={draft !== null}
            onDone={done}
            onClose={() => setOpen(null)}
          />
        )}
        {open === "apply" && draft && view.data && (
          <Ask
            key="apply"
            title={`${unitName} 졸업 인증을 적용할까요?`}
            confirm="적용하기"
            pending={apply.isPending}
            onConfirm={() => apply.mutate()}
            onClose={() => setOpen(null)}
          >
            <Facts
              rows={[
                { name: "적용할 학생", value: peopleLabel(view.data.students) },
                {
                  name: "꼭 할 항목",
                  value: draft.required.length > 0 ? `${draft.required.length}개` : "없음",
                },
                {
                  name: "고를 항목",
                  value:
                    draft.optional.length > 0
                      ? `${draft.optional.length}개 중 ${draft.min}개 이상`
                      : "없음",
                },
              ]}
            />
          </Ask>
        )}
        {open === "history" && (
          <HistoryDrawer
            key="history"
            of={key}
            load={() => adminApi.certificationHistory(unitId)}
            restore={(item) => adminApi.restoreCertification(unitId, version, item.id)}
            onClose={() => setOpen(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

/** 채울 것을 번호 붙은 칸으로 늘어놓는다. 고르는 항목은 모두 한 칸에 들어가고, 그 안에서만 고른다. */
function Requirements({ required, optional, min }: Certification) {
  if (required.length === 0 && optional.length === 0) {
    return <Panel className="text-muted flex min-h-16 items-center px-6 text-[15px]">없음</Panel>;
  }
  return (
    <ol className="flex flex-col gap-2.5">
      {required.map((item, i) => (
        <li key={item.text}>
          <Panel className="flex min-h-16 items-center gap-3.5 px-6 py-4">
            <StepNumber value={i + 1} />
            <ItemText item={item} />
          </Panel>
        </li>
      ))}
      {optional.length > 0 && (
        <li>
          <Panel className="flex items-start gap-3.5 px-6 pt-4 pb-5">
            {required.length > 0 && <StepNumber value={required.length + 1} />}
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <h2 className="text-primary-strong flex min-h-7 items-center text-base font-extrabold tabular-nums">
                {min === null ? "고를 항목" : `${min}개 이상`}
              </h2>
              <ul className="grid gap-2 lg:grid-cols-2">
                {optional.map((item) => (
                  <li
                    key={item.text}
                    className="bg-surface flex min-h-16 items-center rounded-[10px] px-4 py-2.5"
                  >
                    <ItemText item={item} />
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
        </li>
      )}
    </ol>
  );
}

function ItemText({ item }: { item: CertItem }) {
  return (
    <span className="flex min-w-0 flex-1 items-center justify-between gap-4">
      <span className="flex min-w-0 flex-col gap-0.5 leading-[1.45] break-keep">
        <span className="text-base font-semibold">{item.text}</span>
        {item.detail && <span className="text-muted text-sm">{item.detail}</span>}
      </span>
      {item.cohort_from !== null && (
        <span className="text-body flex-none text-sm font-bold tabular-nums">
          {item.cohort_from % 100}학번부터
        </span>
      )}
    </span>
  );
}

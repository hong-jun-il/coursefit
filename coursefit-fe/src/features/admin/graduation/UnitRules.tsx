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
  /** 적용 중인 것과 작성 중인 것이 다 있을 때 "적용 중"을 고른 트랙. 다른 트랙을 고르면 작성 중인 것부터 보인다 */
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
                  { value: "draft", label: "작성 중" },
                ]}
              />
            ) : (
              <span className="text-warn px-1 text-[15px] font-bold">작성 중</span>
            )}
          </span>
        )}
      </div>
      {view.isError && <LoadError error={view.error} />}
      {view.isPending && <Spinner />}
      {view.data && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <ItemList title="필수" items={shown?.required ?? []} />
          <ItemList
            title="선택"
            items={shown?.optional ?? []}
            need={shown?.optional.length ? shown.min : null}
          />
        </div>
      )}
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
                  name: "필수",
                  value: draft.required.length > 0 ? `${draft.required.length}개` : "없음",
                },
                {
                  name: "선택",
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

function ItemList({
  title,
  items,
  need,
}: {
  title: string;
  items: CertItem[];
  /** 몇 개를 채워야 하는지 */
  need?: number | null;
}) {
  return (
    <Panel className="flex flex-col px-6 pt-5 pb-2.5">
      <div className="flex min-h-7 items-center justify-between gap-3 pb-4">
        <h2 className="text-lg font-extrabold tracking-[-0.02em]">{title}</h2>
        {need != null && (
          <span className="text-primary-strong text-[15px] font-bold tabular-nums">
            {need}개 이상
          </span>
        )}
      </div>
      {items.length === 0 ? (
        <p className="text-muted border-surface-2 flex min-h-[60px] items-center border-t text-[15px]">
          없음
        </p>
      ) : (
        <ul>
          {items.map((item) => (
            <li
              key={item.text}
              className="border-surface-2 flex min-h-[60px] items-center justify-between gap-4 border-t py-3"
            >
              <span className="flex min-w-0 flex-col gap-0.5 leading-[1.45] break-keep">
                <span className="text-base font-semibold">{item.text}</span>
                {item.detail && <span className="text-muted text-sm">{item.detail}</span>}
              </span>
              {item.cohort_from !== null && (
                <span className="text-body flex-none text-sm font-bold tabular-nums">
                  {item.cohort_from % 100}학번부터
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

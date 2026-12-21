"use client";

import { useQuery } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { queryKeys } from "@/lib/queryKeys";
import type { ActivityMode, ActivityRow, ActivityStats } from "@/types/admin";
import { cn } from "@/utils/cn";
import { adminApi, fileUrl, type StatsFilter } from "../api";
import { useAdmin } from "../components/AdminFrame";
import { Drawer } from "../components/Modal";
import { Bar, HeadActions, headButton, Panel, Segment, Waiting } from "../components/parts";
import { Picker } from "../components/Picker";
import { useAddress } from "../components/useAddress";
import { unitGroups } from "../components/useUnits";
import { Scope } from "./Scope";
import { TrackNames } from "./TrackPairs";

const LANES = ["all", "비교과", "자격증", "교외"].map((lane) => ({
  value: lane,
  label: lane === "all" ? "전체" : lane,
}));
const MODES: { value: ActivityMode; label: string }[] = [
  { value: "done", label: "지난 활동" },
  { value: "planned", label: "계획한 활동" },
];
const YEARS = [1, 2, 3, 4];

/** 학년·학기마다 많이 한 활동 (시안 A12-1). */
export function Activities() {
  const me = useAdmin();
  const [params, address] = useAddress();
  const mode: ActivityMode = params.get("mode") === "planned" ? "planned" : "done";
  const filter: StatsFilter = {
    cohort: Number(params.get("cohort")) || null,
    college: me.college ? null : params.get("college"),
    unit: params.get("unit"),
    lane: params.get("lane"),
    mode,
  };
  const query = useQuery({
    queryKey: queryKeys.adminStats("activities", filter),
    queryFn: () => adminApi.activityStats(filter),
    placeholderData: (before) => before,
  });
  const [opened, setOpened] = useState<ActivityRow | null>(null);
  const view = query.data;
  if (!view) return query.isError ? <LoadError error={query.error} /> : <Spinner />;

  const college = view.colleges.find((c) => c.name === (me.college ?? filter.college));
  return (
    <>
      <HeadActions>
        <a href={fileUrl("/stats/activities.xlsx", filter)} download className={headButton()}>
          엑셀로 받기
        </a>
      </HeadActions>
      <Scope options={view} filter={filter} onChange={address}>
        {college && (
          <Picker
            label="트랙·학과"
            value={filter.unit ?? null}
            groups={[
              { items: [{ value: null as string | null, label: "전체 트랙" }] },
              ...unitGroups(college).map((g) => ({
                label: g.label,
                items: g.items.map((i) => ({ value: i.value as string | null, label: i.label })),
              })),
            ]}
            onChange={(unit) => address({ unit })}
          />
        )}
        <Segment
          label="활동 종류"
          options={LANES}
          value={filter.lane ?? "all"}
          onChange={(lane) => address({ lane: lane === "all" ? null : lane })}
        />
        <span className="ml-auto">
          <Segment
            label="지난 활동과 계획한 활동"
            options={MODES}
            value={mode}
            onChange={(next) => address({ mode: next === "done" ? null : next })}
          />
        </span>
      </Scope>
      {query.isError && <LoadError error={query.error} />}
      <Waiting on={query.isPlaceholderData}>
        <Years view={view} opened={opened} onOpen={setOpened} />
      </Waiting>
      <AnimatePresence>
        {opened && (
          <ActivityDrawer
            key="activity"
            row={opened}
            filter={filter}
            onClose={() => setOpened(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function Years({
  view,
  opened,
  onOpen,
}: {
  view: ActivityStats;
  opened: ActivityRow | null;
  onOpen: (row: ActivityRow) => void;
}) {
  // 막대의 길이를 학기끼리 비교할 수 있게 모든 학기에서 가장 큰 수에 맞춘다
  const most = Math.max(...view.terms.flatMap((t) => t.items.map((i) => i.count)), 1);
  return (
    <div className="grid items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {YEARS.map((year) => (
        <Panel key={year} className="flex min-w-0 flex-col gap-3.5 px-5 pt-4 pb-3.5">
          <h2 className="text-[17px] font-extrabold">{year}학년</h2>
          {view.terms
            .filter((t) => t.year === year)
            .map((t) => (
              <section
                key={t.term}
                aria-label={`${year}학년 ${t.term}학기`}
                className="border-surface-2 flex min-h-[210px] flex-col gap-0.5 border-t pt-3.5 first-of-type:border-t-0 first-of-type:pt-0"
              >
                <h3 className="pb-0.5 text-[14.5px] font-bold">{t.term}학기</h3>
                {t.items.length === 0 && <span className="text-muted pt-2 text-sm">없음</span>}
                {t.items.map((row) => {
                  const on = opened?.lane === row.lane && opened.name === row.name;
                  return (
                    <button
                      key={`${row.lane} ${row.name}`}
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => onOpen(row)}
                      className={cn(
                        "-mx-2.5 flex flex-col gap-1.5 rounded-[10px] px-2.5 py-2 text-left transition-colors duration-150",
                        on ? "bg-surface" : "hover:bg-surface/70",
                      )}
                    >
                      <span className="flex w-full items-start justify-between gap-2 text-[14.5px] leading-[1.4]">
                        <span className="font-semibold break-keep">{row.name}</span>
                        <span className="flex-none font-extrabold tabular-nums">
                          {row.count.toLocaleString()}명
                        </span>
                      </span>
                      <span className="flex w-full">
                        <Bar value={row.count} max={most} className="h-[5px]" />
                      </span>
                    </button>
                  );
                })}
              </section>
            ))}
        </Panel>
      ))}
    </div>
  );
}

/** 막대의 가장 높은 높이 */
const TALL = 150;

/** 활동 하나를 어느 학기에 몇 명이 했는지 (시안 A12-2). */
function ActivityDrawer({
  row,
  filter,
  onClose,
}: {
  row: ActivityRow;
  filter: StatsFilter;
  onClose: () => void;
}) {
  const query = useQuery({
    queryKey: queryKeys.adminStats("activity", { ...filter, lane: row.lane, name: row.name }),
    queryFn: () => adminApi.activity(row.lane, row.name, filter),
  });
  const view = query.data;
  const most = Math.max(...(view?.terms.map((t) => t.count ?? 0) ?? []), 1);
  return (
    <Drawer title={row.name} sub={row.lane} width={420} onClose={onClose}>
      {query.isError && <LoadError error={query.error} />}
      {query.isPending && <Spinner />}
      {view && (
        <>
          <section className="flex flex-col gap-3.5">
            <h3 className="text-[15px] font-bold">학기별 학생 수</h3>
            <ul className="border-line-strong grid grid-cols-8 border-b">
              {view.terms.map((t) => (
                <li
                  key={`${t.year}-${t.term}`}
                  className="flex h-[190px] flex-col items-center justify-end gap-1.5"
                >
                  <span className="sr-only">
                    {t.year}학년 {t.term}학기
                  </span>
                  <span
                    className={cn(
                      "text-[13px] tabular-nums",
                      t.count === most ? "font-extrabold" : "text-muted font-semibold",
                    )}
                  >
                    {/* 5명이 안 되는 학기는 몇 명인지 보이지 않는다 */}
                    {t.count ?? <abbr title="5명 미만">&lt;5</abbr>}
                  </span>
                  <span
                    aria-hidden="true"
                    style={{ height: ((t.count ?? 0) / most) * TALL }}
                    className="bg-primary w-6 rounded-t"
                  />
                </li>
              ))}
            </ul>
            <div aria-hidden="true" className="-mt-1.5 grid grid-cols-8">
              {view.terms.map((t) => (
                <span
                  key={`${t.year}-${t.term}`}
                  className="text-muted text-center text-[13px] tabular-nums"
                >
                  {t.year}-{t.term}
                </span>
              ))}
            </div>
          </section>
          {view.pairs.length > 0 && (
            <section>
              <h3 className="text-muted pb-1.5 text-[13px] font-bold">트랙 조합별 학생 수</h3>
              <ul>
                {view.pairs.map((pair) => (
                  <li
                    key={pair.tracks.join("+")}
                    className="border-surface-2 flex min-h-[62px] items-center justify-between gap-4 border-t py-2.5"
                  >
                    <TrackNames tracks={pair.tracks} />
                    <span className="flex-none text-[15px] font-extrabold tabular-nums">
                      {pair.count.toLocaleString()}명
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </Drawer>
  );
}

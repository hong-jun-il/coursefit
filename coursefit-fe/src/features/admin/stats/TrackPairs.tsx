"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { queryKeys } from "@/lib/queryKeys";
import type { TrackPair, TrackStats } from "@/types/admin";
import { cn } from "@/utils/cn";
import { adminApi, fileUrl, type StatsFilter } from "../api";
import { useAdmin } from "../components/AdminFrame";
import {
  Bar,
  Empty,
  HeadActions,
  headButton,
  ListAndDetail,
  Panel,
  pickedRow,
  Waiting,
} from "../components/parts";
import { Picker } from "../components/Picker";
import { useAddress } from "../components/useAddress";
import { peopleLabel } from "../format";
import { cohortName, Scope } from "./Scope";

const COLUMNS =
  "grid grid-cols-[minmax(150px,1.25fr)_minmax(60px,1fr)_62px_44px] items-center gap-3 px-3 xl:gap-4";

/** 어떤 트랙을 함께 듣는지 (시안 A12). 1트랙과 2트랙의 순서는 가리지 않는다. */
export function TrackPairs() {
  const me = useAdmin();
  const [params, address] = useAddress();
  const filter: StatsFilter = {
    cohort: Number(params.get("cohort")) || null,
    college: me.college ? null : params.get("college"),
    division: params.get("division"),
  };
  const query = useQuery({
    queryKey: queryKeys.adminStats("tracks", filter),
    queryFn: () => adminApi.trackStats(filter),
    placeholderData: (before) => before,
  });
  const view = query.data;
  if (!view) return query.isError ? <LoadError error={query.error} /> : <Spinner />;

  const college = view.colleges.find((c) => c.name === (me.college ?? filter.college));
  return (
    <>
      <HeadActions>
        <a href={fileUrl("/stats/tracks.xlsx", filter)} download className={headButton()}>
          엑셀로 받기
        </a>
      </HeadActions>
      <Scope options={view} filter={filter} onChange={address}>
        {college && college.divisions.length > 1 && (
          <Picker
            label="학부"
            value={filter.division ?? null}
            groups={[
              {
                items: [
                  { value: null as string | null, label: "전체 학부" },
                  ...college.divisions.map((d) => ({
                    value: d.name as string | null,
                    label: d.name,
                  })),
                ],
              },
            ]}
            onChange={(division) => address({ division })}
          />
        )}
        <span className="text-muted ml-auto text-[15px]">
          학생 <b className="text-ink font-extrabold tabular-nums">{peopleLabel(view.students)}</b>
        </span>
      </Scope>
      {query.isError && <LoadError error={query.error} />}
      <Waiting on={query.isPlaceholderData}>
        <Pairs key={JSON.stringify(filter)} view={view} />
      </Waiting>
    </>
  );
}

function Pairs({ view }: { view: TrackStats }) {
  const [picked, setPicked] = useState<string | null>(null);
  const { items, small } = view;
  const current = items.find((pair) => pair.id === picked) ?? items[0];
  if (!current) {
    return (
      <Panel className="flex">
        <Empty>5명 이상인 조합이 없어요</Empty>
      </Panel>
    );
  }
  const most = items[0].count;
  return (
    <ListAndDetail
      picked={picked}
      detail={<PairDetail pair={current} />}
      list={
        <Panel className="min-w-0 px-[22px] pt-0.5 pb-2.5">
          <div className="relative -mx-3 overflow-x-auto">
            <div className="min-w-[400px]">
              <div className={cn(COLUMNS, "text-muted min-h-[46px] text-[12.5px] font-bold")}>
                <span className="col-span-2">트랙 조합</span>
                <span className="text-right">학생</span>
                <span className="text-right">비율</span>
              </div>
              <ul>
                {items.map((pair) => {
                  const on = pair === current;
                  return (
                    <li key={pair.id} className="border-surface-2 border-t first:border-t-0">
                      <button
                        type="button"
                        aria-current={on ? "true" : undefined}
                        onClick={() => setPicked(pair.id)}
                        className={cn(
                          COLUMNS,
                          "min-h-[60px] w-full rounded-[10px] py-2 text-left transition-colors duration-150",
                          on ? pickedRow : "hover:bg-surface/70",
                        )}
                      >
                        <TrackNames tracks={pair.tracks} />
                        <Bar value={pair.count} max={most} />
                        <span className="text-right text-[15px] font-extrabold tabular-nums">
                          {pair.count.toLocaleString()}명
                        </span>
                        <span className="text-muted text-right text-sm tabular-nums">
                          {pair.percent}%
                        </span>
                      </button>
                    </li>
                  );
                })}
                {small > 0 && (
                  <li className="border-surface-2 text-muted flex min-h-12 items-center justify-between gap-4 border-t px-3 text-sm">
                    <span>5명 미만인 조합</span>
                    <span className="tabular-nums">{small}가지</span>
                  </li>
                )}
              </ul>
            </div>
          </div>
        </Panel>
      }
    />
  );
}

export function TrackNames({ tracks }: { tracks: string[] }) {
  return (
    <span className="flex min-w-0 flex-col gap-px text-[14.5px] leading-[1.4] font-bold [overflow-wrap:anywhere] break-keep">
      {tracks.map((track) => (
        <span key={track}>{track}</span>
      ))}
    </span>
  );
}

/** 고른 조합의 학번과 1트랙 (시안 A12의 오른쪽). */
function PairDetail({ pair }: { pair: TrackPair }) {
  const most = Math.max(...pair.cohorts.map((c) => c.count), 1);
  return (
    <Panel className="flex flex-col px-5 pt-5 pb-3">
      <h2 className="flex flex-col text-[17px] leading-[1.35] font-extrabold tracking-[-0.02em] break-keep">
        {pair.tracks.map((track) => (
          <span key={track}>{track}</span>
        ))}
      </h2>
      <span className="pt-2.5 text-[28px] font-extrabold tracking-[-0.03em] tabular-nums">
        {pair.count.toLocaleString()}
        <span className="text-body text-[15px] font-semibold tracking-normal">명</span>
      </span>
      {pair.cohorts.length > 0 && (
        <>
          <h3 className="text-muted pt-[18px] pb-1.5 text-[13px] font-bold">학번</h3>
          <ul>
            {pair.cohorts.map((row) => (
              <li
                key={row.cohort ?? "rest"}
                className="border-surface-2 grid min-h-[42px] grid-cols-[60px_minmax(0,1fr)_48px] items-center gap-2 border-t"
              >
                <span className="text-[14.5px]">
                  {row.cohort === null ? "기타" : cohortName(row.cohort)}
                </span>
                <Bar value={row.count} max={most} />
                <span className="text-right text-[15px] font-extrabold tabular-nums">
                  {row.count}명
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {pair.first.length > 0 && (
        <>
          <h3 className="text-muted pt-[18px] pb-1.5 text-[13px] font-bold">1트랙</h3>
          <ul>
            {pair.first.map((row) => (
              <li
                key={row.track ?? "rest"}
                className="border-surface-2 flex min-h-[42px] items-center justify-between gap-3 border-t"
              >
                <span className="text-[14.5px] break-keep">{row.track ?? "기타"}</span>
                <span className="flex-none text-[15px] font-extrabold tabular-nums">
                  {row.count}명
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BottomBar } from "@/components/layout/BottomBar";
import { SubHeader } from "@/components/layout/SubHeader";
import { WideHead } from "@/components/layout/WideHead";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { FilterChips, Spinner } from "@/components/ui";
import { EmptyState, emptyAction } from "@/components/ui/EmptyState";
import { LoadError } from "@/components/ui/LoadError";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { queryKeys } from "@/lib/queryKeys";
import { useSeniorsTabStore } from "@/stores/seniorsTabStore";
import type { CareersGroup, CareersView } from "@/types/seniors";
import { cn } from "@/utils/cn";
import { shortUnitName } from "@/utils/korean";
import { seniorsApi } from "./api";
import { comboOf } from "./components/parts";

const groupOf = (value: string | null): CareersGroup =>
  value === "track1" || value === "track2" ? value : "combo";

/** 4d 취업현황: 같은 조합이나 같은 트랙 선배들이 졸업하고 어디로 갔는지. */
export function CareersScreen() {
  const studentId = useRequireStudent();
  const router = useRouter();
  const group = groupOf(useSearchParams().get("group"));
  const { data, error } = useQuery({
    queryKey: queryKeys.seniorCareers(group),
    queryFn: () => seniorsApi.careers(group),
    enabled: Boolean(studentId),
    placeholderData: keepPreviousData,
  });

  return (
    // 데스크톱에서는 기업과 직무를 나란히 둔다 (시안 8o)
    <div
      data-wide
      className="bg-surface flex flex-1 flex-col lg:gap-[18px] lg:bg-transparent lg:px-7 lg:pt-6 lg:pb-7"
    >
      <div className="contents lg:hidden">
        <SubHeader title="취업현황" backHref="/roadmap/seniors" />
      </div>
      <WideHead backHref="/roadmap/seniors" backLabel="선배 로드맵" title="취업현황" />
      {data ? (
        <Body
          data={data}
          onGroup={(next) =>
            router.replace(`/roadmap/seniors/careers?group=${next}`, { scroll: false })
          }
        />
      ) : error ? (
        <div className="px-5 pt-6">
          <LoadError error={error} />
        </div>
      ) : (
        <Spinner />
      )}
    </div>
  );
}

function Body({ data, onGroup }: { data: CareersView; onGroup: (group: CareersGroup) => void }) {
  const setTab = useSeniorsTabStore((state) => state.setTab);
  const setScope = useSeniorsTabStore((state) => state.setScope);
  const desktop = useIsDesktop();
  const tracks = data.tracks.map(shortUnitName);
  const title =
    data.group === "combo" ? comboOf(data.tracks) : (tracks[data.group === "track1" ? 0 : 1] ?? "");
  const groups: { id: CareersGroup; label: string }[] = [
    { id: "combo", label: "내 트랙 조합" },
    // 데스크톱은 자리가 넉넉해 트랙을 정식 이름으로 보여준다
    ...(desktop ? data.tracks : tracks).map((name, i) => ({
      id: i === 0 ? ("track1" as const) : ("track2" as const),
      label: `${name} 전체`,
    })),
  ];
  const openRanking = (scope: "combo" | "all") => {
    setTab("ranking");
    setScope(scope);
  };

  return (
    <>
      <div className="flex flex-col gap-3 bg-white px-6 pt-1 pb-4 lg:gap-3.5 lg:bg-transparent lg:p-0">
        <div className="flex flex-col gap-1.5">
          <p className="text-muted text-sm font-semibold">응답 선배 {data.answered}명</p>
          <h2 className="text-[23px] leading-[1.35] font-extrabold tracking-[-0.03em] break-keep lg:text-xl">
            {title}
            <br className="lg:hidden" /> 선배들은 이렇게 갔어요
          </h2>
        </div>
        {/* 트랙이 하나뿐이면 내 조합과 트랙 전체가 같다 */}
        {tracks.length > 1 && (
          <FilterChips
            label="볼 선배"
            options={groups}
            value={data.group}
            onChange={onGroup}
            className="-mx-6 px-6 lg:m-0 lg:gap-2 lg:p-0 lg:[&>button]:h-[38px] lg:[&>button]:px-3.5 lg:[&>button]:text-sm lg:[&>button[aria-pressed=false]]:bg-white"
          />
        )}
      </div>

      {data.answered === 0 ? (
        <EmptyState
          title="졸업 후 진로를 알려 준 선배가 없어요"
          sub="랭킹에서 다른 선배들의 로드맵을 볼 수 있어요"
        >
          <Link href="/roadmap/seniors" onClick={() => openRanking("all")} className={emptyAction}>
            랭킹 보기
          </Link>
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-2.5 px-4 pt-3 pb-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:p-0">
          <dl className="grid grid-cols-3 gap-2 lg:col-span-2 lg:gap-4">
            {data.results.map((result, i) => (
              <div
                key={result.label}
                className="flex flex-col gap-1 rounded-2xl bg-white px-4 py-3.5 lg:rounded-[20px] lg:px-6 lg:py-5"
              >
                <dt className="text-muted text-[12.5px] font-semibold">{result.label}</dt>
                <dd
                  className={cn(
                    "text-[22px] font-extrabold tracking-[-0.02em] tabular-nums",
                    i === 0 && "text-primary",
                  )}
                >
                  {result.percent}%
                </dd>
              </div>
            ))}
          </dl>
          {data.jobs.length > 0 && (
            <section className="flex flex-col gap-2.5 rounded-[20px] bg-white px-5 py-4 lg:order-1 lg:gap-3.5 lg:px-6 lg:py-[22px]">
              <h3 className="font-bold lg:text-[17px] lg:font-extrabold">어떤 직무로 일하나요</h3>
              <ul className="flex flex-col gap-2.5">
                {data.jobs.map((job) => (
                  <li key={job.label} className="flex flex-col gap-1">
                    <span className="flex justify-between gap-3 text-[13.5px]">
                      <span className="font-semibold">{job.label}</span>
                      <span className="text-muted font-bold tabular-nums">{job.percent}%</span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="bg-surface-2 h-1.5 overflow-hidden rounded-full"
                    >
                      <span
                        className="bg-primary block h-full rounded-full transition-[width] duration-500"
                        style={{ width: `${job.percent}%` }}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {data.company_shown + data.company_hidden > 0 && (
            <section className="flex flex-col gap-2.5 rounded-[20px] bg-white px-5 py-4 lg:gap-3.5 lg:px-6 lg:py-[22px]">
              <div className="flex items-baseline justify-between">
                <h3 className="font-bold lg:text-[17px] lg:font-extrabold">취업한 기업</h3>
                <span className="text-hint text-[12.5px]">
                  공개 {data.company_shown}명 · 비공개 {data.company_hidden}명
                </span>
              </div>
              {data.companies.length > 0 && (
                <ul className="flex flex-wrap gap-1.5">
                  {data.companies.map((company) => (
                    <li
                      key={company.name}
                      className="bg-primary-soft text-primary-strong flex h-8 items-center rounded-lg px-2.5 text-[13px] font-bold"
                    >
                      {company.name} {company.count}명
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}

      {/* 랭킹에는 트랙 하나로 거르는 칸이 없어서 내 조합을 볼 때만 둔다 */}
      {data.group === "combo" && data.answered > 0 && (
        <>
          <Link
            href="/roadmap/seniors"
            onClick={() => openRanking("combo")}
            className="press bg-primary hidden h-[46px] items-center self-start rounded-xl px-6 text-[15px] font-bold text-white lg:flex"
          >
            이 조합 선배 로드맵 {data.count}개 보기
          </Link>
          <div className="contents lg:hidden">
            <BottomBar>
              <Link
                href="/roadmap/seniors"
                onClick={() => openRanking("combo")}
                className={emptyAction}
              >
                이 조합 선배 로드맵 {data.count}개 보기
              </Link>
            </BottomBar>
          </div>
        </>
      )}
    </>
  );
}

"use client";

import { SubHeader } from "@/components/layout/SubHeader";
import { WideHead } from "@/components/layout/WideHead";
import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";
import { useMe } from "@/hooks/useMe";
import { cn } from "@/utils/cn";

/** 동의서의 요약. 온보딩의 동의 화면과 같은 내용이다. */
const ITEMS = [
  { label: "가져오는 정보", value: "학적 · 수강 · 성적 · 트랙" },
  { label: "쓰는 곳", value: "졸업요건 계산, 로드맵 추천, 학과 통계" },
  { label: "보관 기간", value: "탈퇴하면 바로 삭제" },
];

/** 7d 수집·이용 동의 내역: 무엇에 동의했는지 다시 본다. */
export function ConsentScreen() {
  const { data, error } = useMe();
  return (
    // 데스크톱에서는 내용이 짧아 640px 카드 하나로 둔다 (시안 8q)
    <div
      data-wide
      className="bg-surface flex flex-1 flex-col sm:rounded-[20px] lg:gap-[18px] lg:bg-transparent lg:px-7 lg:pt-6 lg:pb-7"
    >
      <div className="contents lg:hidden">
        <SubHeader title="수집·이용 동의 내역" backHref="/my" />
      </div>
      <WideHead backHref="/my" backLabel="MY" title="수집·이용 동의 내역" />
      {error && !data ? (
        <div className="px-6 pt-10">
          <LoadError error={error} />
        </div>
      ) : !data ? (
        <Spinner />
      ) : (
        <div className="px-4 pt-3 lg:p-0">
          <section className="flex flex-col gap-3.5 rounded-[20px] bg-white px-5 py-[18px] lg:w-[640px] lg:gap-4 lg:px-7 lg:py-6">
            <div className="flex items-center gap-2">
              <h2 className="flex-1 text-base font-bold">성적·이수내역 수집·이용</h2>
              <span
                className={cn(
                  "rounded-md px-2 py-[3px] text-[12.5px] font-bold",
                  data.consented ? "bg-success-soft text-success-deep" : "bg-surface text-muted",
                )}
              >
                {data.consented ? "동의함" : "동의하지 않음"}
              </span>
            </div>
            <dl className="flex flex-col gap-3.5">
              {ITEMS.map((item) => (
                <div key={item.label} className="flex justify-between gap-3 text-[14.5px]">
                  <dt className="text-muted">{item.label}</dt>
                  <dd className="text-right font-bold">{item.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}
    </div>
  );
}

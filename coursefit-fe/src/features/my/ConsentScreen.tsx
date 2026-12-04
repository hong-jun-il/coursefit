"use client";

import { SubHeader } from "@/components/layout/SubHeader";
import { Notice, Spinner } from "@/components/ui";
import { useMe } from "@/hooks/useMe";
import { errorMessage } from "@/lib/api";
import { cn } from "@/utils/cn";

/** 동의서의 요약. 온보딩의 동의 화면과 같은 내용이다. */
const ITEMS = [
  { label: "가져오는 정보", value: "학적 · 수강 · 성적 · 트랙" },
  { label: "쓰는 곳", value: "졸업요건 계산, 로드맵 추천" },
  { label: "보관 기간", value: "탈퇴하면 바로 삭제" },
];

/** 9d 수집·이용 동의 내역: 무엇에 동의했는지 다시 본다. */
export function ConsentScreen() {
  const { data, error } = useMe();
  return (
    <div className="bg-surface flex flex-1 flex-col sm:rounded-[20px]">
      <SubHeader title="수집·이용 동의 내역" backHref="/my" />
      {error && !data ? (
        <div className="px-6 pt-10">
          <Notice tone="danger">{errorMessage(error)}</Notice>
        </div>
      ) : !data ? (
        <Spinner />
      ) : (
        <div className="px-4 pt-3">
          <section className="flex flex-col gap-3.5 rounded-[20px] bg-white px-5 py-[18px]">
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

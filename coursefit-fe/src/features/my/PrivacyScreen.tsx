"use client";

import { SubHeader } from "@/components/layout/SubHeader";
import { WideHead } from "@/components/layout/WideHead";
import { useStudentId } from "@/hooks/useStudentId";
import { POLICY, POLICY_DATE, type PolicyArticle } from "./privacy";

const TITLE = "개인정보 처리방침";

/** 7n 개인정보 처리방침. 로그인하지 않아도 볼 수 있다. */
export function PrivacyScreen() {
  // 로그인하기 전에 열었으면 돌아갈 곳은 첫 화면이다
  const signedIn = Boolean(useStudentId());
  const backHref = signedIn ? "/my" : "/";
  return (
    <div
      data-wide
      className="flex flex-1 flex-col bg-white sm:rounded-[20px] lg:gap-[18px] lg:bg-transparent lg:px-7 lg:pt-6 lg:pb-7"
    >
      <div className="contents lg:hidden">
        <SubHeader title={TITLE} backHref={backHref} />
      </div>
      <WideHead backHref={backHref} backLabel={signedIn ? "MY" : "처음으로"} title={TITLE} />
      <article className="flex flex-col gap-7 px-6 pt-2.5 pb-10 lg:w-[640px] lg:gap-8 lg:rounded-[20px] lg:bg-white lg:px-7 lg:py-6">
        <p className="text-muted text-[12.5px] tabular-nums">시행일 {POLICY_DATE}</p>
        {POLICY.map((article, i) => (
          <Article key={article.title} number={i + 1} {...article} />
        ))}
      </article>
    </div>
  );
}

function Article({ number, title, items, text }: PolicyArticle & { number: number }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-[15.5px] font-bold">
        {number}. {title}
      </h2>
      {text && <p className="text-body text-sm leading-[1.65] break-keep">{text}</p>}
      {items && (
        <dl className="flex flex-col gap-3">
          {items.map((item) => (
            <div key={item.label} className="flex flex-col gap-0.5">
              <dt className="text-sm leading-[1.65] font-semibold">{item.label}</dt>
              <dd className="text-body text-sm leading-[1.65] break-keep">{item.text}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

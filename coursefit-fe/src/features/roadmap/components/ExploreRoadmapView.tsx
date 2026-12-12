"use client";

import Link from "next/link";
import { useState } from "react";
import { BottomBar } from "@/components/layout/BottomBar";
import { Intro, Rise } from "@/components/ui";
import type { ExploreRoadmap } from "@/types/roadmap";
import { cn } from "@/utils/cn";
import { shortUnitName } from "@/utils/korean";
import { Pending } from "./Pending";

/** 3b-1 탐색 로드맵: 담아 둔 조합을 바꿔 가며 학년별로 무엇을 듣는지 본다. */
export function ExploreRoadmapView({
  data,
  intro,
}: {
  data: ExploreRoadmap;
  /** 등장 효과를 틀지 */
  intro: boolean;
}) {
  const [selected, setSelected] = useState(0);
  const combo = data.combos[selected] ?? data.combos[0];
  const { student } = data;
  if (!combo) {
    return (
      <p className="text-muted flex flex-1 items-center justify-center px-6 text-sm">
        아직 만든 탐색 로드맵이 없어요.
      </p>
    );
  }
  return (
    <Intro play={intro} className="flex flex-1 flex-col">
      <Rise>
        <div className="flex flex-col gap-1.5 px-6 pt-2.5">
          <p className="text-primary text-sm font-semibold">
            탐색 로드맵 · {student.year}학년 {student.term}학기
          </p>
          <h1 className="text-2xl leading-[1.35] font-extrabold tracking-[-0.03em]">
            어떤 조합이 나에게
            <br />
            맞을지 비교해 보세요
          </h1>
        </div>
      </Rise>
      <Rise>
        <div
          role="group"
          aria-label="조합 고르기"
          className="grid gap-2 px-6 pt-[18px]"
          style={{
            gridTemplateColumns: `repeat(${Math.min(3, data.combos.length)}, minmax(0, 1fr))`,
          }}
        >
          {data.combos.map((c, i) => (
            <button
              key={c.label}
              type="button"
              aria-pressed={i === selected}
              onClick={() => setSelected(i)}
              className={cn(
                "flex h-[52px] min-w-0 flex-col items-center justify-center gap-px rounded-[14px] px-1 transition-colors duration-200",
                i === selected ? "bg-ink text-white" : "bg-surface text-ink",
              )}
            >
              <span className="text-sm font-bold">{c.label}</span>
              <span
                className={cn(
                  "w-full truncate text-center text-[11.5px] font-semibold",
                  i === selected ? "text-white" : "text-muted",
                )}
              >
                {[c.track1, c.track2]
                  .filter((t) => t !== null)
                  .map(shortUnitName)
                  .join("×")}
              </span>
            </button>
          ))}
        </div>
      </Rise>
      <Rise>
        <div className="flex flex-col gap-2.5 px-6 pt-4">
          {combo.sections.map((section) =>
            section.shared ? (
              <section
                key={section.title}
                className="bg-surface flex flex-col gap-2.5 rounded-[18px] px-[18px] py-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">{section.title}</h2>
                  <span className="text-muted rounded-md bg-white px-[7px] py-[3px] text-[12.5px] font-semibold">
                    모든 조합 공통
                  </span>
                </div>
                <p className="text-muted text-sm leading-[1.6]">
                  {section.items.length > 0
                    ? section.items.join(" · ")
                    : "정해진 전공 과목이 없어요."}
                </p>
              </section>
            ) : (
              <section
                key={section.title}
                className="border-plan flex flex-col gap-2.5 rounded-[18px] border-[1.5px] border-dashed px-[18px] py-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">{section.title}</h2>
                  <span className="bg-primary-soft text-primary rounded-md px-[7px] py-[3px] text-[12.5px] font-bold">
                    조합 {combo.letter}일 때
                  </span>
                </div>
                {section.items.length > 0 ? (
                  <ul className="flex flex-wrap gap-1.5">
                    {section.items.map((name) => (
                      <li
                        key={name}
                        className="bg-primary-soft text-primary rounded-[10px] px-2.5 py-1.5 text-[13.5px] font-semibold"
                      >
                        {name}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted text-sm">정해진 전공기초·전공필수가 없어요.</p>
                )}
                {section.note && <p className="text-hint text-[13px]">{section.note}</p>}
              </section>
            ),
          )}
        </div>
      </Rise>
      <BottomBar>
        <div className="w-28 flex-none">
          <Pending className="bg-surface text-ink flex h-14 w-full items-center justify-center rounded-2xl text-base font-bold">
            비교
          </Pending>
        </div>
        <div className="min-w-0 flex-1">
          <Link
            href="/roadmap/seniors"
            className="bg-primary flex h-14 w-full items-center justify-center rounded-2xl text-base font-bold text-white transition-opacity duration-150 active:opacity-80"
          >
            선배 로드맵 보기
          </Link>
        </div>
      </BottomBar>
    </Intro>
  );
}

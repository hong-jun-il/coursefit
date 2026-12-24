"use client";

import type { ReactNode } from "react";
import type { Graduation, GraduationStandard } from "@/types/admin";
import { cn } from "@/utils/cn";
import { RightIcon } from "../components/icons";
import { TextButton } from "../components/parts";
import { peopleLabel } from "../format";
import { NumberField } from "./NumberField";
import { entryName, liberalTotal, majorTotal, rangeName, sameCourses } from "./standard";

/** 칸에 적을 수 있는 가장 큰 수. 서버도 같은 수로 막는다 */
const MOST = { credits: 200, areas: 5, points: 5000, gpa: 4.5 };

/** 기준마다의 단추 둘. 바꾼 것이 없으면 누를 수 없다 */
const ACTION =
  "press disabled:bg-track-soft disabled:text-muted h-10 flex-1 rounded-[10px] text-sm font-bold whitespace-nowrap disabled:border-transparent disabled:scale-100!";

/** 이름 위, 값 아래의 한 칸. was는 임시 저장한 값과 다를 때 학생에게 적용 중인 값이다. */
function Field({
  name,
  was = null,
  wide = false,
  children,
}: {
  name: string;
  was?: string | null;
  /** 두 칸 너비를 다 쓸지 */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", wide && "col-span-2")}>
      <span className="text-body flex items-baseline gap-1.5 text-[13px] font-semibold whitespace-nowrap">
        {name}
        {was !== null && (
          <s className="text-muted font-medium tabular-nums">
            <span className="sr-only">적용 중 </span>
            {was}
          </s>
        )}
      </span>
      <div className="flex min-h-[34px] items-center gap-1.5">{children}</div>
    </div>
  );
}

/** 볼 수만 있을 때의 수와 단위. 비어 있으면 줄 하나를 긋는다. */
function Value({ unit, children }: { unit: string; children: string | null }) {
  if (children === null) {
    return <span role="img" aria-label="아직 없음" className="bg-icon h-0.5 w-3.5 rounded-full" />;
  }
  return (
    <span className="text-ink text-[17px] font-bold whitespace-nowrap tabular-nums">
      {children}
      <span className="text-muted text-[13px] font-semibold"> {unit}</span>
    </span>
  );
}

/** 전공·교양처럼 여러 칸을 묶은 것. 오른쪽에 합계를 적는다. */
function Group({
  name,
  total,
  children,
}: {
  name?: string;
  total?: string | null;
  children: ReactNode;
}) {
  return (
    <div
      role={name ? "group" : undefined}
      aria-label={name}
      className="border-line grid grid-cols-2 gap-x-2.5 gap-y-3.5 border-t py-[18px]"
    >
      {name && (
        <div className="col-span-2 flex items-baseline justify-between">
          <h3 className="text-base font-extrabold">{name}</h3>
          <span className="text-body text-[15px] font-bold tabular-nums">{total ?? "–"}</span>
        </div>
      )}
      {children}
    </div>
  );
}

type NumberKey = Exclude<keyof Graduation, "conv1" | "conv2" | "courses">;
type PairKey = "conv1" | "conv2";

const text = (value: number | null, decimal: boolean) =>
  value === null ? null : decimal ? value.toFixed(1) : value.toLocaleString();

/**
 * 학번 묶음 하나의 기준 (시안 A1). 고칠 수 있는 관리자에게는 칸이 늘 열려 있고, 볼 수만 있으면 수만 보인다.
 * 임시 저장한 것이 있으면 그 값을 보이고, 달라진 칸의 이름 옆에 학생에게 적용 중인 값을 줄 그어 적는다.
 */
export function StandardColumn({
  standard,
  value: g,
  latest,
  edit,
  onCourses,
}: {
  standard: GraduationStandard;
  /** 칸에 보일 값 */
  value: Graduation;
  /** 가장 최근 학번의 기준인지. 바탕을 옅게 칠한다 */
  latest: boolean;
  edit?: {
    /** 저장하지 않은 것이 있는지 */
    dirty: boolean;
    /** 비어 있는 칸을 알릴지 */
    checked: boolean;
    onChange: (value: Graduation) => void;
    onUndo: () => void;
    onSave: () => void;
    onDiscard: () => void;
    onApply: () => void;
  };
  /** 교양필수 과목을 연다 */
  onCourses: () => void;
}) {
  const { active, draft } = standard;
  const set = (changes: Partial<Graduation>) => edit?.onChange({ ...g, ...changes });

  const single = (
    key: NumberKey,
    name: string,
    unit: string,
    { max = "credits", wide }: { max?: keyof typeof MOST; wide?: boolean } = {},
  ) => {
    const decimal = max === "gpa";
    const was = active && active[key] !== g[key] ? text(active[key], decimal) : null;
    return (
      <Field name={name} was={was} wide={wide}>
        {edit ? (
          <NumberField
            label={name}
            unit={unit}
            value={g[key]}
            onChange={(value) => set({ [key]: value })}
            max={MOST[max]}
            decimal={decimal}
            checked={edit.checked}
          />
        ) : (
          <Value unit={unit}>{text(g[key], decimal)}</Value>
        )}
      </Field>
    );
  };
  const pair = (key: PairKey, name: string, units: [string, string]) => {
    const [a, b] = g[key];
    const old = active?.[key];
    const was = old && (old[0] !== a || old[1] !== b) ? old.join(" + ") : null;
    return (
      <Field name={name} was={was} wide>
        {units.map((unit, i) =>
          edit ? (
            <NumberField
              key={unit}
              label={`${name} ${unit}`}
              unit={unit}
              value={g[key][i]}
              onChange={(value) => set({ [key]: i === 0 ? [value, b] : [a, value] })}
              max={MOST.credits}
              checked={edit.checked}
            />
          ) : (
            <span key={unit} className="flex-1">
              <Value unit={unit}>{text(g[key][i], false)}</Value>
            </span>
          ),
        )}
      </Field>
    );
  };

  const major = majorTotal(g);
  const liberal = liberalTotal(g);
  const courses = g.courses.length;
  const wasCourses =
    active && !sameCourses(active.courses, g.courses) ? `${active.courses.length}과목` : null;
  const pending = edit ? edit.dirty || draft !== null : false;

  return (
    <section
      aria-label={rangeName(standard)}
      className={cn(
        // 너비에 따라 한 번에 한 칸, 두 칸, 세 칸이 딱 맞게 들어온다. 옆 칸이 잘려 보이지 않는다
        "min-w-0 flex-[1_0_100%] rounded-xl px-3 pt-[18px] sm:px-5 @min-[560px]:flex-[1_0_50%] @min-[900px]:flex-[1_0_33.333%]",
        edit?.dirty
          ? "bg-primary-faint shadow-[inset_0_0_0_2px_var(--color-primary)]"
          : latest && "bg-latest",
      )}
    >
      <div className="flex flex-col gap-[3px] pb-[18px]">
        <div className="flex h-6 items-center justify-between gap-2">
          <h2 className="text-base font-extrabold tracking-[-0.02em] whitespace-nowrap sm:text-[17px]">
            {rangeName(standard)}
          </h2>
          {edit?.dirty ? (
            <TextButton onClick={edit.onUndo}>되돌리기</TextButton>
          ) : (
            edit &&
            draft && (
              <TextButton tone="danger" onClick={edit.onDiscard}>
                임시 저장 삭제
              </TextButton>
            )
          )}
        </div>
        <span className="text-body text-[13.5px] whitespace-nowrap tabular-nums">
          {entryName(standard)}
        </span>
        <span className="text-muted text-[13.5px] whitespace-nowrap tabular-nums">
          {peopleLabel(standard.students)}
          {active && (
            <>
              {" · "}
              <b className="text-success-deep font-bold">적용 중</b>
            </>
          )}
          {draft && (
            <>
              {" · "}
              <b className="text-warn font-bold">임시 저장</b>
            </>
          )}
        </span>
        {edit && (
          <div className="flex gap-1.5 pt-3">
            <button
              type="button"
              disabled={!edit.dirty}
              onClick={edit.onSave}
              className={cn(ACTION, "border-line border bg-white")}
            >
              임시 저장
            </button>
            <button
              type="button"
              disabled={!pending}
              onClick={edit.onApply}
              className={cn(ACTION, "bg-primary text-white")}
            >
              적용하기
            </button>
          </div>
        )}
      </div>
      <Group>{single("total", "졸업학점", "학점", { wide: true })}</Group>
      <Group name="전공" total={major === null ? null : `${major}학점`}>
        {pair("conv1", "융합전공Ⅰ", ["1트랙", "2트랙"])}
        {pair("conv2", "융합전공Ⅱ", ["주전공", "부전공"])}
        {single("intensive", "심화전공", "학점")}
        {single("basic", "전공기초", "학점")}
        {single("required", "전공필수", "학점")}
        {single("minor_required", "부전공 전공필수", "학점")}
      </Group>
      <Group name="교양" total={liberal === null ? null : `${liberal}학점 이상`}>
        {single("liberal_basic", "교양필수", "학점")}
        <Field name="교양필수 과목" was={wasCourses}>
          {edit ? (
            <button
              type="button"
              onClick={onCourses}
              className="border-line-chip text-primary-strong press h-[34px] min-w-0 flex-1 rounded-lg border bg-white text-[13.5px] font-bold"
            >
              {courses > 0 ? `${courses}과목` : "+ 과목 추가"}
            </button>
          ) : courses > 0 ? (
            <TextButton onClick={onCourses} className="flex items-center gap-0.5 text-[15px]">
              {courses}과목
              <RightIcon />
            </TextButton>
          ) : (
            <Value unit="">{null}</Value>
          )}
        </Field>
        {single("liberal_selective", "선택필수교양", "학점")}
        {single("liberal_areas", "선택필수 영역", "영역", { max: "areas" })}
        {single("liberal_free", "자율", "학점", { wide: true })}
      </Group>
      <Group>
        {single("points", "비교과", "포인트", { max: "points" })}
        {single("gpa", "평점", "이상", { max: "gpa" })}
      </Group>
    </section>
  );
}

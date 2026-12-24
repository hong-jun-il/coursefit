"use client";

import type { ReactNode } from "react";
import type { Graduation, GraduationStandard } from "@/types/admin";
import { cn } from "@/utils/cn";
import { RightIcon } from "../components/icons";
import { TextButton } from "../components/parts";
import { peopleLabel } from "../format";
import { NumberField } from "./NumberField";
import { entryName, liberalTotal, majorTotal, rangeName } from "./standard";

/** 칸에 적을 수 있는 가장 큰 수. 서버도 같은 수로 막는다 */
const MOST = { credits: 200, areas: 5, points: 5000, gpa: 4.5 };

const HEIGHT = { head: "h-[98px]", big: "h-[54px]", group: "h-[50px]", row: "h-10" };
type Height = keyof typeof HEIGHT;

/** 왼쪽에 적는 이름과 줄의 높이. 옆의 칸들도 이 순서와 높이를 따른다 */
const ROWS: [string, Height][] = [
  ["졸업학점", "big"],
  ["전공", "group"],
  ["융합전공Ⅰ", "row"],
  ["융합전공Ⅱ", "row"],
  ["심화전공", "row"],
  ["전공기초", "row"],
  ["전공필수", "row"],
  ["교양", "group"],
  ["교양필수", "row"],
  ["선택필수교양", "row"],
  ["자율", "row"],
  ["비교과", "big"],
  ["평점", "big"],
];

/** 왼쪽의 이름 줄. 칸마다 이름을 따로 읽어 주므로 화면 낭독기에는 숨긴다. */
export function RowNames() {
  return (
    <div aria-hidden="true" className="w-24 flex-none sm:w-[150px]">
      <div className={HEIGHT.head} />
      {ROWS.map(([name, height]) => (
        <div
          key={name}
          className={cn(
            "flex items-center",
            HEIGHT[height],
            height === "row"
              ? "text-body pl-2 text-[13.5px] font-semibold sm:pl-5 sm:text-[14.5px]"
              : "border-line border-t pl-1 text-base font-extrabold",
          )}
        >
          {name}
        </div>
      ))}
    </div>
  );
}

/** 큰 수나 작은 수와 단위. 비어 있으면 줄 하나를 긋는다. */
function Value({
  big = false,
  unit,
  children,
}: {
  big?: boolean;
  unit: string;
  children: ReactNode;
}) {
  if (children === null) {
    return <span role="img" aria-label="아직 없음" className="bg-icon h-0.5 w-3.5 rounded-full" />;
  }
  return (
    <span
      className={cn(
        "text-ink whitespace-nowrap tabular-nums",
        big ? "text-[19px] font-extrabold tracking-[-0.02em]" : "text-[15px] font-semibold",
      )}
    >
      {children}
      <span className="text-muted text-[13.5px] font-semibold tracking-normal"> {unit}</span>
    </span>
  );
}

const pair = (values: [number | null, number | null]) =>
  values.includes(null) ? null : values.join(" + ");

const Divider = () => <span aria-hidden="true" className="bg-line-strong h-3 w-px flex-none" />;

/** 학번 묶음 하나의 기준. edit을 주면 숫자를 고칠 수 있다 (시안 A1, A1-2). */
export function StandardColumn({
  standard,
  latest,
  action,
  edit,
  onCourses,
}: {
  standard: GraduationStandard;
  /** 가장 최근 학번의 기준인지. 바탕을 옅게 칠한다 */
  latest: boolean;
  /** 이름 옆의 단추 */
  action?: ReactNode;
  edit?: { value: Graduation; checked: boolean; onChange: (value: Graduation) => void };
  /** 교양필수 과목을 연다 */
  onCourses: () => void;
}) {
  const g = edit?.value ?? standard.active ?? standard.draft;
  if (!g) return null;
  const set = (changes: Partial<Graduation>) => edit?.onChange({ ...g, ...changes });
  const field = (
    label: string,
    unit: string,
    value: number | null,
    onChange: (value: number | null) => void,
    max: keyof typeof MOST = "credits",
  ) => (
    <NumberField
      label={label}
      unit={unit}
      value={value}
      onChange={onChange}
      max={MOST[max]}
      decimal={max === "gpa"}
      checked={edit?.checked ?? false}
    />
  );
  const cells: Record<string, ReactNode> = {
    졸업학점: edit ? (
      field("졸업학점", "학점", g.total, (total) => set({ total }))
    ) : (
      <Value big unit="학점">
        {g.total}
      </Value>
    ),
    전공: (
      <Value big unit="학점">
        {majorTotal(g)}
      </Value>
    ),
    융합전공Ⅰ: edit ? (
      <>
        {field("융합전공Ⅰ 1트랙", "1트랙", g.conv1[0], (n) => set({ conv1: [n, g.conv1[1]] }))}
        {field("융합전공Ⅰ 2트랙", "2트랙", g.conv1[1], (n) => set({ conv1: [g.conv1[0], n] }))}
      </>
    ) : (
      <Value unit="학점">{pair(g.conv1)}</Value>
    ),
    융합전공Ⅱ: edit ? (
      <>
        {field("융합전공Ⅱ 주전공", "주전공", g.conv2[0], (n) => set({ conv2: [n, g.conv2[1]] }))}
        {field("융합전공Ⅱ 부전공", "부전공", g.conv2[1], (n) => set({ conv2: [g.conv2[0], n] }))}
      </>
    ) : (
      <Value unit="학점">{pair(g.conv2)}</Value>
    ),
    심화전공: edit ? (
      field("심화전공", "학점", g.intensive, (intensive) => set({ intensive }))
    ) : (
      <Value unit="학점">{g.intensive}</Value>
    ),
    전공기초: edit ? (
      field("전공기초", "학점", g.basic, (basic) => set({ basic }))
    ) : (
      <Value unit="학점">{g.basic}</Value>
    ),
    전공필수: edit ? (
      <>
        {field("전공필수", "학점", g.required, (required) => set({ required }))}
        {field("부전공 전공필수", "부전공", g.minor_required, (n) => set({ minor_required: n }))}
      </>
    ) : (
      <>
        <Value unit="학점">{g.required}</Value>
        {g.minor_required !== null && (
          <>
            <Divider />
            <span className="text-muted text-[13.5px] font-semibold whitespace-nowrap">
              부전공 <Value unit="학점">{g.minor_required}</Value>
            </span>
          </>
        )}
      </>
    ),
    교양: (
      <Value big unit="학점 이상">
        {liberalTotal(g)}
      </Value>
    ),
    교양필수: edit ? (
      <>
        {field("교양필수", "학점", g.liberal_basic, (n) => set({ liberal_basic: n }))}
        <button
          type="button"
          onClick={onCourses}
          className="border-line-chip text-primary-strong press h-[34px] min-w-0 flex-1 rounded-lg border bg-white text-[13.5px] font-bold"
        >
          {g.courses.length > 0 ? `${g.courses.length}과목` : "+ 과목 추가"}
        </button>
      </>
    ) : (
      <>
        <Value unit="학점">{g.liberal_basic}</Value>
        {g.courses.length > 0 && (
          <>
            <Divider />
            <TextButton onClick={onCourses} className="flex items-center gap-0.5">
              {g.courses.length}과목
              <RightIcon />
            </TextButton>
          </>
        )}
      </>
    ),
    선택필수교양: edit ? (
      <>
        {field("선택필수교양", "학점", g.liberal_selective, (n) => set({ liberal_selective: n }))}
        {field(
          "선택필수교양 영역",
          "영역",
          g.liberal_areas,
          (n) => set({ liberal_areas: n }),
          "areas",
        )}
      </>
    ) : (
      <>
        <Value unit="학점">{g.liberal_selective}</Value>
        {g.liberal_areas !== null && g.liberal_areas > 0 && (
          <>
            <Divider />
            <Value unit="영역 이상">{`${g.liberal_areas}개`}</Value>
          </>
        )}
      </>
    ),
    자율: edit ? (
      field("자율", "학점", g.liberal_free, (n) => set({ liberal_free: n }))
    ) : (
      <Value unit="학점 이상">{g.liberal_free}</Value>
    ),
    비교과: edit ? (
      field("비교과", "포인트", g.points, (points) => set({ points }), "points")
    ) : (
      <Value big unit="포인트">
        {g.points?.toLocaleString() ?? null}
      </Value>
    ),
    평점: edit ? (
      field("평점", "이상", g.gpa, (gpa) => set({ gpa }), "gpa")
    ) : (
      <Value big unit="이상">
        {g.gpa?.toFixed(1) ?? null}
      </Value>
    ),
  };

  return (
    <section
      aria-label={rangeName(standard)}
      className={cn(
        // 너비에 따라 한 번에 한 칸, 두 칸, 세 칸이 딱 맞게 들어온다. 옆 칸이 잘려 보이지 않는다
        "min-w-0 flex-[1_0_100%] rounded-xl @min-[512px]:flex-[1_0_50%] @min-[768px]:flex-[1_0_33.333%]",
        edit
          ? "bg-primary-faint shadow-[inset_0_0_0_2px_var(--color-primary)]"
          : latest && "bg-latest",
      )}
    >
      <div className={cn(HEIGHT.head, "flex flex-col gap-[3px] px-3 pt-[18px] sm:px-5")}>
        <div className="flex h-6 items-center justify-between gap-2">
          <h2 className="text-base font-extrabold tracking-[-0.02em] whitespace-nowrap sm:text-[17px]">
            {rangeName(standard)}
          </h2>
          {action}
        </div>
        <span className="text-body text-[13.5px] whitespace-nowrap tabular-nums">
          {entryName(standard)}
        </span>
        <span className="text-muted text-[13.5px] whitespace-nowrap tabular-nums">
          {peopleLabel(standard.students)}
          {standard.active && !edit && (
            <>
              {" · "}
              <b className="text-success-deep font-bold">적용 중</b>
            </>
          )}
          {(standard.draft || edit) && (
            <>
              {" · "}
              <b className="text-warn font-bold">작성 중</b>
            </>
          )}
        </span>
      </div>
      <dl>
        {ROWS.map(([name, height]) => (
          <div
            key={name}
            className={cn(
              "px-3 sm:px-5",
              HEIGHT[height],
              height !== "row" && "border-line border-t",
            )}
          >
            <dt className="sr-only">{name}</dt>
            <dd className={cn("flex h-full items-center", edit ? "gap-1.5" : "gap-2.5")}>
              {cells[name]}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

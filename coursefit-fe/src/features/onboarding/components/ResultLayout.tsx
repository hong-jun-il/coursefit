import Image from "next/image";
import type { ReactNode } from "react";
import { blankTerms, bugiHeight, RoadLine, roadPoints } from "@/features/home/components/RoadHero";
import type { StudentBrief } from "@/types/onboarding";
import { cn } from "@/utils/cn";

// 길 그림은 홈의 좌표(800×352)를 그대로 쓰고, 왼쪽으로 언덕만 600 더 이어 그린다.
// 오른쪽 끝에 붙여 두어 창이 좁아지면 왼쪽 언덕부터 잘린다.
const LEFT = 600;
const W = LEFT + 800;
const H = 352;
const BUGI_H = 164;

/** 지금 학기에 상상부기가 서 있는 길. 꾸밈이라 읽어 주지 않는다. */
function Road({ student }: { student: StudentBrief }) {
  const terms = blankTerms(student);
  const here = terms.findIndex((term) => term.state === "current");
  const points = roadPoints(terms);
  const at = points[here];
  const bugiH = bugiHeight(at, BUGI_H);
  const bugiW = (bugiH * 226) / 320;
  return (
    <div aria-hidden="true" className="absolute right-0 bottom-0" style={{ width: W, height: H }}>
      <svg viewBox={`${-LEFT} 0 ${W} ${H}`} fill="none" className="absolute inset-0 size-full">
        <path
          d={`M${-LEFT} ${H}V262C-440 290 -128 220 0 256C128 292 240 288 368 260S640 176 800 202V${H}Z`}
          className="fill-road-far"
        />
        <path
          d={`M${-LEFT} ${H}V318C-440 290 -176 356 0 322C176 288 320 338 480 306S704 268 800 290V${H}Z`}
          className="fill-road-near"
        />
        <RoadLine terms={terms} here={here} />
      </svg>
      {terms.map((term, i) => (
        <span
          key={term.label}
          className={cn(
            "absolute -translate-x-1/2 text-[13px] leading-none",
            i === here ? "text-primary-strong font-extrabold" : "text-road-text font-bold",
          )}
          style={{ left: LEFT + points[i].x, top: points[i].y + 24 }}
        >
          {term.label}
        </span>
      ))}
      <Image
        src="/sangsangbugi.png"
        alt=""
        width={226}
        height={320}
        sizes="120px"
        priority
        className="absolute"
        style={{
          left: LEFT + at.x + 6 - bugiW / 2,
          top: at.y - 12 - bugiH,
          width: bugiW,
          height: bugiH,
        }}
      />
    </div>
  );
}

type Props = {
  title: ReactNode;
  student: StudentBrief;
  /** 이름 아래에 붙이는 트랙과 이수 유형 */
  chips?: string[];
  /** 길 그림 아래의 흰 카드에 들어갈 내용 */
  children: ReactNode;
  footer: ReactNode;
};

/**
 * 종정시에서 불러온 결과를 보여주는 단계의 데스크톱 배치 (불러오기 완료, 이수내역 분석).
 * 위에 제목과 지금 학기까지의 길, 가운데에 흰 카드 하나, 오른쪽 아래에 버튼을 둔다. 휴대폰에서는 StepLayout을 쓴다.
 */
export function ResultLayout({ title, student, chips = [], children, footer }: Props) {
  return (
    <div data-result className="flex flex-col gap-4 pt-7">
      <section className="bg-road-sky relative flex min-h-[352px] overflow-hidden rounded-3xl">
        <Road student={student} />
        <div className="relative flex flex-col gap-[18px] p-9">
          <h1 className="text-4xl leading-[1.3] font-extrabold tracking-[-0.04em] whitespace-pre-line">
            {title}
          </h1>
          <div className="flex flex-col gap-[5px]">
            <p className="text-lg font-extrabold">{student.name}</p>
            <p className="text-road-text text-[15px] font-semibold">
              {student.admission_unit.name} · {student.year}학년 {student.term}학기
            </p>
          </div>
          {chips.length > 0 && (
            <ul className="flex flex-col items-start gap-1.5">
              {chips.map((chip) => (
                <li
                  key={chip}
                  className="text-primary-strong rounded-lg bg-white px-[11px] py-1.5 text-[13.5px] font-bold"
                >
                  {chip}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <section className="rounded-2xl bg-white px-8 py-7">{children}</section>
      <div className="flex flex-col items-end gap-3 pt-2 [&>button]:w-[220px]">{footer}</div>
    </div>
  );
}

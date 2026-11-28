import { Card, Meter, Notice } from "@/components/ui";
import type { GraduationCheck } from "@/types/onboarding";

/** 졸업요건 확인 결과: 총 학점, 트랙별 학점, 교양, 비교과를 한 카드에 보여준다. */
export function GraduationCard({ check }: { check: GraduationCheck }) {
  const hasProgress = check.total.in_progress > 0;
  return (
    <>
      <Card tone="outline" title="졸업요건 확인 결과" aside={check.liberal?.rule_label}>
        <Meter
          label="총 이수학점"
          earned={check.total.earned}
          inProgress={check.total.in_progress}
          required={check.total.required ?? 130}
          unit="학점"
        />
        {check.tracks.map((t) => (
          <div key={t.slot} className="flex flex-col gap-1">
            <Meter
              label={`${t.role} ${t.name}`}
              earned={t.subtotal.earned}
              inProgress={t.subtotal.in_progress}
              required={t.subtotal.required ?? 39}
              unit="학점"
            />
            <p className="text-muted text-xs tabular-nums">
              기초 {t.basic.earned + t.basic.in_progress}/{t.basic.required}
              {t.basic_shared && " (다른 트랙 과목으로 인정)"} · 필수{" "}
              {t.required.earned + t.required.in_progress}/{t.required.required} · 선택{" "}
              {t.elective.earned + t.elective.in_progress}
            </p>
          </div>
        ))}
        {check.liberal && (
          <div className="flex flex-col gap-1">
            <Meter
              label="교양"
              earned={check.liberal.total.earned}
              inProgress={check.liberal.total.in_progress}
              required={check.liberal.total.required ?? 31}
              unit="학점"
            />
            <p className="text-muted text-xs tabular-nums">
              필수 {check.liberal.basic.earned}/{check.liberal.basic.required} · 선택필수{" "}
              {check.liberal.selective.earned}/{check.liberal.selective.required} · 분야{" "}
              {check.liberal.areas.earned}/{check.liberal.areas.required}
            </p>
          </div>
        )}
        <Meter
          label="비교과 포인트"
          earned={check.points.earned}
          required={check.points.required}
          unit="P"
        />
        {hasProgress && (
          <div className="text-muted flex gap-3 text-xs">
            <span className="flex items-center gap-1">
              <span className="bg-primary size-2 rounded-sm" />
              이수
            </span>
            <span className="flex items-center gap-1">
              <span className="bg-progress size-2 rounded-sm" />
              이번 학기 신청
            </span>
          </div>
        )}
      </Card>
      {check.notes.map((note) => (
        <Notice key={note} tone="warn">
          <b>확인 필요</b> · {note}
        </Notice>
      ))}
    </>
  );
}

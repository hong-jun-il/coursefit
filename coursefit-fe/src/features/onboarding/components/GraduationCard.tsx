import { Card, Meter } from "@/components/ui";
import type { GraduationCheck } from "@/types/onboarding";
import { shortUnitName } from "@/utils/korean";

/** 졸업요건 확인 결과: 총 학점, 트랙별 학점, 교양, 비교과를 한 카드에 보여준다. */
export function GraduationCard({ check }: { check: GraduationCheck }) {
  const hasProgress = check.total.in_progress > 0;
  return (
    <Card tone="outline" title="졸업요건 확인 결과">
      <Meter
        label="총 이수학점"
        earned={check.total.earned}
        inProgress={check.total.in_progress}
        required={check.total.required ?? 130}
        unit="학점"
      />
      {check.tracks.map((t) => (
        <Meter
          key={t.slot}
          label={`${check.tracks.length > 1 ? `${t.slot}트랙` : "전공"} ${shortUnitName(t.name)}`}
          earned={t.subtotal.earned}
          inProgress={t.subtotal.in_progress}
          required={t.subtotal.required ?? 39}
          unit="학점"
        />
      ))}
      {check.liberal && (
        <Meter
          label="교양"
          earned={check.liberal.total.earned}
          inProgress={check.liberal.total.in_progress}
          required={check.liberal.total.required ?? 31}
          unit="학점"
        />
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
            <span className="bg-primary size-2 rounded-xs" />
            이수
          </span>
          <span className="flex items-center gap-1">
            <span className="bg-progress size-2 rounded-xs" />
            이번 학기 신청
          </span>
        </div>
      )}
    </Card>
  );
}

import { Notice, Spinner } from "@/components/ui";

/** 단계 데이터가 아직 없을 때: 불러오는 중이거나 실패했거나. */
export function StepStatus({ error }: { error: string | null }) {
  if (error) {
    return (
      <div className="px-6 pt-16">
        <Notice tone="danger">{error}</Notice>
      </div>
    );
  }
  return <Spinner />;
}

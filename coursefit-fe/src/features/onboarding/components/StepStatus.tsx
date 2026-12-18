import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";

/** 단계 데이터가 아직 없을 때: 불러오는 중이거나 실패했거나. */
export function StepStatus({ error }: { error: unknown }) {
  if (error) {
    return (
      <div className="px-6 pt-16">
        <LoadError error={error} />
      </div>
    );
  }
  return <Spinner />;
}

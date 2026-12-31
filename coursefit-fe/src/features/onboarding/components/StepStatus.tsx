import { Spinner } from "@/components/ui";
import { LoadError } from "@/components/ui/LoadError";

/**
 * 단계 데이터가 아직 없을 때: 불러오는 중이거나 실패했거나.
 * 두 칸인 단계는 split을 준다. 불러오는 동안에도 틀의 너비가 같아 뒤로 가기가 옆으로 튀지 않는다.
 */
export function StepStatus({ error, split = false }: { error: unknown; split?: boolean }) {
  if (error) {
    return (
      <div data-split={split || undefined} className="px-6 pt-16">
        <LoadError error={error} />
      </div>
    );
  }
  if (!split) return <Spinner />;
  return (
    <div data-split className="flex flex-1 flex-col">
      <Spinner />
    </div>
  );
}

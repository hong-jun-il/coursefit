const ROWS = ["a", "b", "c", "d", "e", "f"];

/** 로드맵을 불러오는 동안 보여주는 뼈대. 실제 화면과 같은 자리에 같은 크기의 덩어리를 둔다. */
export function RoadmapSkeleton() {
  return (
    <div
      role="status"
      aria-label="불러오는 중이에요"
      className="flex flex-1 animate-pulse flex-col motion-reduce:animate-none"
    >
      <div className="flex min-h-11 items-center justify-between px-5 pt-3">
        <div className="bg-surface-2 h-8 w-28 rounded-lg" />
        <div className="bg-surface-2 h-11 w-28 rounded-xl" />
      </div>
      <div className="flex gap-1.5 px-5 pt-1.5">
        <div className="bg-surface-2 h-6 w-24 rounded-lg" />
        <div className="bg-surface-2 h-6 w-28 rounded-lg" />
      </div>
      <div className="flex h-8 items-center px-5 pt-2">
        <div className="bg-surface-2 h-5 w-48 rounded-md" />
      </div>
      <div className="flex flex-col gap-2 px-4 pt-4">
        <div className="bg-surface-2 mx-1.5 my-3 h-5 w-16 rounded-md" />
        {ROWS.map((key) => (
          <div key={key} className="bg-surface-2 h-14 rounded-[14px]" />
        ))}
      </div>
    </div>
  );
}

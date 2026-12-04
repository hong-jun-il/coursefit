const YEARS = ["a", "b"];

/** 로드맵을 불러오는 동안 보여주는 뼈대. 실제 화면과 같은 자리에 같은 크기의 덩어리를 둔다. */
export function RoadmapSkeleton() {
  return (
    <div
      role="status"
      aria-label="불러오는 중이에요"
      className="flex flex-1 animate-pulse flex-col motion-reduce:animate-none"
    >
      <div className="flex items-center justify-between px-5 pt-4">
        <div className="bg-surface-2 h-8 w-20 rounded-lg" />
        <div className="bg-surface-2 h-7 w-40 rounded-lg" />
      </div>
      <div className="bg-surface-2 mx-5 mt-3.5 h-[132px] rounded-[18px]" />
      <div className="flex flex-col gap-3.5 px-5 pt-4">
        {YEARS.map((key) => (
          <div key={key} className="flex flex-col gap-1.5">
            <div className="bg-surface-2 h-5 w-12 rounded-md" />
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-surface-2 h-[150px] rounded-[14px]" />
              <div className="bg-surface-2 h-[150px] rounded-[14px]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

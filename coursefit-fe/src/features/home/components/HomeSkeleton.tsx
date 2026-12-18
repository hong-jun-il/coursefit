import { cn } from "@/utils/cn";

function Block({ className }: { className?: string }) {
  return <div className={cn("bg-surface-2 rounded-lg", className)} />;
}

function CardSkeleton({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3.5 rounded-[20px] bg-white px-5 py-[18px]">{children}</div>
  );
}

/** 홈을 불러오는 동안 보여주는 뼈대. 실제 화면과 같은 자리에 같은 크기의 덩어리를 둔다. */
export function HomeSkeleton() {
  return (
    <div
      role="status"
      aria-label="불러오는 중이에요"
      className="bg-surface flex flex-1 animate-pulse flex-col motion-reduce:animate-none sm:rounded-t-[20px]"
    >
      <div className="flex flex-col gap-3 bg-white px-6 pt-3.5 pb-4 sm:rounded-t-[20px]">
        <div className="flex items-center gap-3">
          <Block className="size-11 rounded-full" />
          <div className="flex flex-col gap-1.5">
            <Block className="h-6 w-24" />
            <Block className="h-4 w-40" />
          </div>
        </div>
        <div className="flex gap-1.5">
          <Block className="h-7 w-32" />
          <Block className="h-7 w-24" />
        </div>
      </div>
      <div className="flex flex-col gap-2.5 px-4 pt-3 pb-4">
        <div className="flex flex-col gap-4 rounded-[20px] bg-white pb-[18px]">
          <Block className="h-[344px] rounded-t-[20px] rounded-b-none" />
          {["a", "b", "c"].map((key) => (
            <Block key={key} className="mx-5 h-3 rounded-full" />
          ))}
        </div>
        <CardSkeleton>
          <Block className="h-6 w-20" />
          <div className="grid grid-cols-3 gap-2">
            {["a", "b", "c"].map((key) => (
              <Block key={key} className="h-[100px] rounded-[14px]" />
            ))}
          </div>
          <Block className="h-12 rounded-xl" />
          <Block className="h-5 w-44" />
          {["a", "b", "c"].map((key) => (
            <div key={key} className="flex flex-col gap-1.5">
              <Block className="h-5 w-36" />
              <Block className="h-[7px] rounded-full" />
              <Block className="h-4 w-52" />
            </div>
          ))}
        </CardSkeleton>
      </div>
    </div>
  );
}

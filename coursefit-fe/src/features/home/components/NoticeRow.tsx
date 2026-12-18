import type { NoticeItem } from "@/types/home";
import { cn } from "@/utils/cn";
import { dotDate } from "@/utils/date";

/**
 * 공지 한 줄. 누르면 학교 홈페이지의 원문이 새 창으로 열린다.
 * 홈 카드에서는 첫 줄 위에 선이 없고, 전체 화면(tall)에서는 모든 줄 위에 선이 있다.
 */
export function NoticeRow({ notice, tall = false }: { notice: NoticeItem; tall?: boolean }) {
  return (
    <li className={cn("border-surface-2 border-t", !tall && "first:border-t-0")}>
      <a
        href={notice.url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          "lg:hover:bg-surface/70 flex items-center gap-2.5 transition-[opacity,background-color] duration-200 active:opacity-60 lg:-mx-2.5 lg:rounded-xl lg:px-2.5",
          tall ? "min-h-16 py-2.5" : "min-h-14 py-2",
        )}
      >
        <span className={cn("flex min-w-0 flex-1 flex-col", tall ? "gap-[3px]" : "gap-0.5")}>
          <span className="text-[14.5px] leading-[1.4] font-semibold">{notice.title}</span>
          <span className="text-muted text-[12.5px]">
            {dotDate(notice.date)}
            {notice.category && ` · ${notice.category}`}
          </span>
        </span>
        {notice.is_new && (
          <span className="bg-primary flex-none rounded-md px-1.5 py-0.5 text-xs font-bold text-white">
            새 글
          </span>
        )}
      </a>
    </li>
  );
}

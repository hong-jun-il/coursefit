import Image from "next/image";
import { cn } from "@/utils/cn";

/**
 * 프로필 사진. 올린 사진이 없으면 상상부기 얼굴을 쓴다 (시안 6b·6c·6e·7a).
 * 이름은 옆에 글자로 보이므로 읽어 주지 않는다.
 */
export function Avatar({
  size,
  src = null,
  className,
}: {
  size: number;
  /** 올린 프로필 사진의 주소 */
  src?: string | null;
  className?: string;
}) {
  return (
    <Image
      src={src ?? "/sangsang-bugi-avatar.png"}
      alt=""
      width={size}
      height={size}
      // 올린 사진은 서버가 이미 작게 줄여 두었다
      unoptimized={src !== null}
      // 댓글 줄처럼 위아래로 늘어나는 줄 안에서도 동그라미가 찌그러지지 않게 크기를 못 박는다
      style={{ width: size, height: size }}
      className={cn("bg-surface-2 flex-none rounded-full object-cover", className)}
    />
  );
}

/** 아직 만들지 않은 페이지의 자리. */
export function PagePlaceholder({ name }: { name: string }) {
  return (
    <div className="text-muted flex flex-1 items-center justify-center px-6 text-center text-[15px] font-semibold">
      {name} 페이지입니다
    </div>
  );
}

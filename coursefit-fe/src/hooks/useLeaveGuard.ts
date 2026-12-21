"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** 갈 곳을 정하지 않은 뒤로 가기 */
const BACK = "";

/**
 * 저장하지 않은 것이 있을 때(dirty) 화면을 떠나려 하면 붙잡는다. asking이 true인 동안 정말 나갈지 묻는 창을 띄운다.
 * 붙잡는 것: 화면 안의 링크(헤더의 뒤로 가기, 네브바), 브라우저나 휴대폰의 뒤로 가기, 새로 고침과 창 닫기.
 */
export function useLeaveGuard({
  dirty,
  backHref,
}: {
  dirty: boolean;
  /** 뒤로 가기를 눌렀을 때 갈 곳. 없으면 방문 기록대로 앞의 화면으로 간다 */
  backHref?: string;
}) {
  const router = useRouter();
  // 나가려던 곳. 묻고 있지 않으면 null
  const [target, setTarget] = useState<string | null>(null);
  // 뒤로 가기를 한 번 받아 낼 방문 기록을 쌓아 두었는지
  const armed = useRef(false);

  // 뒤로 가기는 막을 수 없어서, 같은 주소의 기록을 하나 더 쌓아 그것이 빠질 때를 알아챈다
  useEffect(() => {
    const arm = () => {
      window.history.pushState(null, "", window.location.href);
      armed.current = true;
    };
    if (dirty && !armed.current) arm();
    const onPop = () => {
      if (!armed.current) return;
      armed.current = false;
      if (dirty) {
        arm();
        setTarget(backHref ?? BACK);
      } else {
        window.history.back(); // 쌓아 둔 것이 필요 없어졌으니 한 번 더 간다
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [dirty, backHref]);

  useEffect(() => {
    if (!dirty) return;
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || link.target === "_blank" || link.origin !== window.location.origin) return;
      // Next.js의 링크가 움직이기 전에 먼저 막는다
      event.preventDefault();
      event.stopPropagation();
      setTarget(link.pathname + link.search);
    };
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [dirty]);

  useEffect(
    () => () => {
      armed.current = false;
      setTarget(null);
    },
    [],
  );

  return {
    asking: target !== null,
    stay: () => setTarget(null),
    leave: () => {
      if (target === null) return;
      setTarget(null);
      if (target === BACK) {
        armed.current = false;
        window.history.go(-2); // 쌓아 둔 기록과 이 화면을 함께 지나간다
      }
      // 쌓아 둔 기록이 있으면 그 자리를 다음 화면으로 바꾼다
      else if (armed.current) router.replace(target);
      else router.push(target);
    },
  };
}

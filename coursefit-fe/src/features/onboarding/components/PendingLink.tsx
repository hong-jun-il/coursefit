"use client";

import { useState } from "react";
import { Button } from "@/components/ui";

/** 시안에는 있지만 도착 화면을 아직 만들지 않은 링크. 누르면 준비 중임을 알린다. */
export function PendingLink({ children }: { children: string }) {
  const [clicked, setClicked] = useState(false);
  return (
    <>
      <Button variant="text" onClick={() => setClicked(true)}>
        {children}
      </Button>
      {clicked && (
        <p role="status" className="text-muted -mt-2 text-center text-[13px]">
          이 화면은 준비 중이에요.
        </p>
      )}
    </>
  );
}

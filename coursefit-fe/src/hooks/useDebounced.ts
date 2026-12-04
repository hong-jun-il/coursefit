"use client";

import { useEffect, useState } from "react";

/** 값이 잠깐 멈췄을 때만 따라오는 값. 글자를 칠 때마다 서버를 부르지 않으려고 쓴다. */
export function useDebounced<T>(value: T, delay = 250): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

"use client";

import { motion } from "motion/react";
import Image from "next/image";

/** 불러오는 중 표시: 상상부기가 한 바퀴씩 돈다. '동작 줄이기'를 켠 기기에서는 멈춰 있다. */
export function Spinner({ label = "불러오는 중이에요" }: { label?: string }) {
  return (
    <div role="status" className="flex flex-1 flex-col items-center justify-center gap-4 py-24">
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 1.4, ease: "linear", repeat: Infinity }}
      >
        <Image src="/sangsangbugi.png" alt="" width={68} height={96} priority />
      </motion.div>
      <span className="text-muted text-sm">{label}</span>
    </div>
  );
}

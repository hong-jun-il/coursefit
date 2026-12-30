"use client";

import { motion } from "motion/react";
import Image from "next/image";

/**
 * 불러오는 중 표시: 상상부기가 한 바퀴씩 돈다. 금방 끝나는 요청에서 번쩍이지 않게 잠깐 뒤에 서서히 나타난다. '동작 줄이기'를 켠 기기에서는 멈춰 있다.
 * 화면 대신 그릴 때가 많아서 data-wide를 단다. 없으면 데스크톱에서 좁은 흰 기둥이 잠깐 나왔다가 넓은 화면으로 바뀐다.
 * small은 목록 끝에서 이어 받을 때 쓴다. 글자 없이 작게 돈다.
 */
export function Spinner({ small = false }: { small?: boolean }) {
  if (small) {
    return (
      <div role="status">
        <motion.div
          animate={{ rotate: [0, 360] }}
          transition={{ duration: 1.4, ease: "linear", repeat: Infinity }}
        >
          <Image src="/sangsangbugi.png" alt="" width={26} height={37} />
        </motion.div>
        <span className="sr-only">불러오는 중이에요</span>
      </div>
    );
  }
  return (
    <motion.div
      role="status"
      data-wide
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25, delay: 0.15 }}
      className="flex flex-1 flex-col items-center justify-center gap-4 py-24"
    >
      <motion.div
        animate={{ rotate: [0, 360] }}
        transition={{ duration: 1.4, ease: "linear", repeat: Infinity }}
      >
        <Image src="/sangsangbugi.png" alt="" width={44} height={62} priority />
      </motion.div>
      <span className="text-muted text-sm">불러오는 중이에요</span>
    </motion.div>
  );
}

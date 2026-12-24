import { comboOf, headOf } from "@/features/seniors/components/parts";
import type { ChatPartner } from "@/types/chat";

type Label = {
  /** "앱 개발자 선배", "익명 후배" */
  name: string;
  /** 목록에서 이름 아래에 오는 글: "모아페이 · 21학번", "24학번 · 모바일소프트웨어 × 빅데이터" */
  brief: string;
  /** 채팅방에서 이름 아래에 오는 글. 선배도 트랙까지 보인다 */
  full: string;
};

const join = (...parts: string[]) => parts.filter(Boolean).join(" · ");

/** 채팅 상대를 부르는 말 (시안 4c-4, 4c-6). 이름과 닉네임은 서로에게 보이지 않는다. */
export function labelOf(partner: ChatPartner): Label {
  if (partner.role === "junior") {
    const who = join(partner.cohort, comboOf(partner.tracks));
    return { name: "익명 후배", brief: who, full: who };
  }
  if (!partner.card) return { name: "선배", brief: "", full: "" };
  const { title, who } = headOf(partner.card);
  return { name: `${title} 선배`, brief: who, full: join(who, comboOf(partner.card.tracks)) };
}

/** 선배 로드맵에서 "채팅하기"로 들어왔으면 돌아갈 그 로드맵의 주소. 아니면 null이다. */
export function cameFrom(from: string | null, partner: ChatPartner | undefined): string | null {
  if (from !== "senior" || partner?.role !== "senior" || !partner.card) return null;
  return `/roadmap/seniors/${partner.card.id}`;
}

import type { NoticeCategory } from "@/types/home";

/** 학교 공지 게시판의 분류. 순서는 게시판과 같고, id는 서버(app/notices.py)와 맞춘다. */
export const NOTICE_CATEGORIES: { id: NoticeCategory; label: string }[] = [
  { id: "all", label: "전체" },
  { id: "stay", label: "Stay & Study in school 장학사업" },
  { id: "hansung", label: "한성공지" },
  { id: "academic", label: "학사" },
  { id: "extra", label: "비교과" },
  { id: "field", label: "현장실습" },
  { id: "career", label: "진로" },
  { id: "job", label: "취업" },
  { id: "scholarship", label: "장학" },
  { id: "startup", label: "창업" },
  { id: "global", label: "국제" },
  { id: "disease", label: "감염병" },
];

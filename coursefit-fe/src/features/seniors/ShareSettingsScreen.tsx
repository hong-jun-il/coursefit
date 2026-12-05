"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Button, Notice, Spinner } from "@/components/ui";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast, toastSoon } from "@/stores/toastStore";
import type {
  Career,
  Outcome,
  SeniorCard,
  ShareSettings,
  ShareSettingsView,
  ShareShow,
} from "@/types/seniors";
import { cn } from "@/utils/cn";
import { seniorsApi } from "./api";
import { CareerBadges, comboOf, headline } from "./components/parts";

const OUTCOMES: Outcome[] = ["재학 중", "취업", "진학", "기타"];
const NOTE_MAX = 20;
const NOTE_PICKS = ["창업", "프리랜서", "구직 중", "군 복무"];

type ToggleKey = "public" | keyof ShareShow;
const TOGGLES: { key: ToggleKey; label: string; sub: string }[] = [
  { key: "public", label: "로드맵 익명 공개", sub: "학번만 보여요" },
  { key: "outcome", label: "취업·진학 결과", sub: "취업, 대학원 같은 결과를 보여줘요" },
  { key: "company", label: "취업한 기업명", sub: '끄면 "핀테크 스타트업"처럼 업종만 보여요' },
  { key: "role", label: "직무", sub: "앱 개발자 같은 직무를 보여줘요" },
  { key: "grades", label: "과목별 성적", sub: "기본으로 숨겨요" },
];

/**
 * 후배에게 보일 머리말. 서버(app/rules/seniors.py의 card)와 같은 규칙으로, 저장하기 전에 미리 보여준다.
 */
function preview(
  form: ShareSettings,
  view: ShareSettingsView,
): Pick<SeniorCard, "who" | "badge" | "company_shown" | "lines" | "tracks"> {
  const { career, show, outcome } = form;
  let badge: SeniorCard["badge"] = null;
  let lines: string[] = [];
  let companyShown = false;
  if (show.outcome) {
    if (outcome === "재학 중") lines = [`${view.year}학년 ${view.term}학기 재학 중`];
    if (outcome === "취업") {
      badge = "취업";
      companyShown = Boolean(show.company && career.company);
      const place = companyShown ? career.company : career.industry;
      lines = [place, show.role ? career.role : null].filter((x): x is string => Boolean(x));
    }
    if (outcome === "진학") {
      badge = "대학원";
      lines = [show.company ? career.school : null, show.role ? career.major : null].filter(
        (x): x is string => Boolean(x),
      );
    }
    if (outcome === "기타") {
      badge = "기타";
      lines = career.note ? [career.note] : [];
    }
  }
  const cohort = `${String(view.cohort % 100).padStart(2, "0")}학번`;
  return { who: `${cohort} 선배`, badge, company_shown: companyShown, lines, tracks: view.tracks };
}

/** 4f 내 로드맵 공개 설정: 졸업 후 진로, 무엇을 보여줄지, 후배에게 보이는 모습. */
export function ShareSettingsScreen() {
  const studentId = useRequireStudent();
  const { data, error } = useQuery({
    queryKey: queryKeys.shareSettings,
    queryFn: seniorsApi.settings,
    enabled: Boolean(studentId),
  });
  if (error && !data) {
    return (
      <div className="flex flex-1 flex-col">
        <SubHeader title="공개 설정" backHref="/roadmap/seniors" />
        <div className="px-5 pt-6">
          <Notice tone="danger">{errorMessage(error)}</Notice>
        </div>
      </div>
    );
  }
  if (!data) return <Spinner />;
  return <SettingsForm view={data} />;
}

function SettingsForm({ view }: { view: ShareSettingsView }) {
  const client = useQueryClient();
  // 저장하기 전까지 고치는 값. 저장하면 서버가 돌려준 값으로 화면이 다시 그려진다
  const [form, setForm] = useState<ShareSettings>(() => ({
    public: view.public,
    outcome: view.outcome,
    career: view.career,
    show: view.show,
  }));
  const setCareer = (key: keyof Career, value: string) =>
    setForm((f) => ({ ...f, career: { ...f.career, [key]: value } }));
  const flip = (key: ToggleKey) =>
    setForm((f) =>
      key === "public"
        ? { ...f, public: !f.public }
        : { ...f, show: { ...f.show, [key]: !f.show[key] } },
    );

  const save = useMutation({
    mutationFn: seniorsApi.saveSettings,
    onSuccess: (saved) => {
      client.setQueryData(queryKeys.shareSettings, saved);
      client.invalidateQueries({ queryKey: queryKeys.seniors });
      toast(
        saved.public === view.public
          ? "저장했어요"
          : saved.public
            ? "로드맵을 공개했어요"
            : "로드맵 공개를 껐어요",
      );
    },
    onError: (e) => toast(errorMessage(e)),
  });

  const card = preview(form, view);
  const note = form.career.note ?? "";

  return (
    <div className="flex flex-1 flex-col">
      <SubHeader title="공개 설정" backHref="/roadmap/seniors" />
      <div className="flex flex-col gap-2 px-6 pt-1.5">
        <h1 className="text-2xl leading-[1.35] font-extrabold tracking-[-0.03em]">
          후배에게 어디까지
          <br />
          보여줄까요?
        </h1>
        <p className="text-muted text-[14.5px]">이름은 어떤 경우에도 보이지 않아요.</p>
      </div>

      <div className="flex flex-col gap-2.5 px-6 pt-[18px]">
        <h2 className="text-muted text-[13.5px] font-bold">졸업 후 진로</h2>
        <div
          role="radiogroup"
          aria-label="졸업 후 진로"
          className="bg-surface flex rounded-xl p-[3px]"
        >
          {OUTCOMES.map((o) => (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={o === form.outcome}
              onClick={() => setForm((f) => ({ ...f, outcome: o }))}
              className={cn(
                "h-11 flex-1 rounded-[10px] text-sm transition-colors duration-200",
                o === form.outcome
                  ? "bg-white font-bold shadow-[0_1px_2px_rgba(3,46,110,0.08)]"
                  : "text-muted font-semibold",
              )}
            >
              {o}
            </button>
          ))}
        </div>
        {form.outcome === "취업" && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Field
                label="회사 이름"
                value={form.career.company}
                onChange={(v) => setCareer("company", v)}
              />
              <Field label="직무" value={form.career.role} onChange={(v) => setCareer("role", v)} />
            </div>
            <Field
              label="업종"
              value={form.career.industry}
              onChange={(v) => setCareer("industry", v)}
            />
            <Hint>
              회사 이름과 직무는 아래 &quot;취업한 기업명&quot;, &quot;직무&quot;를 켰을 때만
              후배에게 보여요. 기업명을 끄면 업종만 보여요.
            </Hint>
          </>
        )}
        {form.outcome === "진학" && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Field
                label="학교"
                value={form.career.school}
                onChange={(v) => setCareer("school", v)}
              />
              <Field
                label="전공"
                value={form.career.major}
                onChange={(v) => setCareer("major", v)}
              />
            </div>
            <Hint>
              학교 이름과 전공은 공개 항목의 &quot;취업한 기업명&quot;, &quot;직무&quot; 스위치를
              따라요.
            </Hint>
          </>
        )}
        {form.outcome === "기타" && (
          <>
            <Field
              label="지금 하고 있는 일"
              value={form.career.note}
              maxLength={NOTE_MAX}
              onChange={(v) => setCareer("note", v)}
              trailing={`${note.length} / ${NOTE_MAX}`}
            />
            <div role="group" aria-label="자주 적는 것" className="flex flex-wrap gap-1.5">
              {NOTE_PICKS.map((pick) => (
                <button
                  key={pick}
                  type="button"
                  onClick={() => setCareer("note", pick)}
                  className="bg-surface flex min-h-9 items-center rounded-full px-3 text-[13.5px] font-semibold transition-opacity duration-150 active:opacity-60"
                >
                  {pick}
                </button>
              ))}
            </div>
            <Hint>적은 내용은 그대로 후배에게 보여요. 비워 두면 &quot;기타&quot;로만 나와요.</Hint>
          </>
        )}
      </div>

      <div className="flex flex-col px-6 pt-2.5">
        <ul className="flex flex-col">
          {TOGGLES.map((t) => {
            const on = t.key === "public" ? form.public : form.show[t.key];
            return (
              <li key={t.key}>
                <ToggleRow label={t.label} sub={t.sub} on={on} onClick={() => flip(t.key)} />
              </li>
            );
          })}
          <li>
            <ToggleRow
              label="후배 질문 받기"
              sub="후배가 익명으로 질문을 보낼 수 있어요"
              on={false}
              onClick={toastSoon}
            />
          </li>
        </ul>
        <Hint className="pt-3">
          로드맵을 공개하면 내 로드맵에 담아 둔 비교과, 자격증, 교외 활동이 랭킹 카드에 &quot;주요
          활동&quot;으로 보여요.
        </Hint>
      </div>

      <div className="flex flex-col gap-2 px-6 pt-4">
        <h2 className="text-muted text-[13.5px] font-bold">후배에게는 이렇게 보여요</h2>
        <div className="border-line flex flex-col gap-1.5 rounded-[18px] border px-[18px] py-4">
          <span className="flex items-center gap-1.5">
            <span className="text-muted text-[13.5px] font-semibold">{card.who}</span>
            <CareerBadges card={card} />
          </span>
          <span className="text-base font-bold">{headline(card)}</span>
          {card.lines.length > 0 && (
            <span className="text-muted text-[13px]">{comboOf(card.tracks)}</span>
          )}
        </div>
      </div>

      <div className="mt-auto px-6 pt-5 pb-4">
        <Button onClick={() => save.mutate(form)} disabled={save.isPending}>
          저장
        </Button>
      </div>
    </div>
  );
}

function Hint({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("text-muted text-[12.5px] leading-normal", className)}>{children}</p>;
}

/** 진로 칸 하나: 작은 이름과 회색 입력칸. */
function Field({
  label,
  value,
  onChange,
  maxLength = 30,
  trailing,
}: {
  label: string;
  value: string | null;
  onChange: (value: string) => void;
  maxLength?: number;
  /** 입력칸 오른쪽의 작은 글 (예: 9 / 20) */
  trailing?: string;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-muted text-[13px] font-semibold">
        {label}
      </label>
      <div className="bg-surface focus-within:border-primary flex h-[50px] items-center gap-2 rounded-[14px] border-2 border-transparent px-3.5 transition-colors duration-200 focus-within:bg-white">
        <input
          id={id}
          value={value ?? ""}
          maxLength={maxLength}
          onChange={(event) => onChange(event.target.value)}
          className="min-w-0 flex-1 bg-transparent text-[15.5px] font-semibold outline-none"
        />
        {trailing && (
          <span className="text-muted flex-none text-[12.5px] font-medium">{trailing}</span>
        )}
      </div>
    </div>
  );
}

/** 켜고 끄는 줄. 스위치는 시안처럼 오른쪽에 둔다. */
function ToggleRow({
  label,
  sub,
  on,
  onClick,
}: {
  label: string;
  sub: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className="border-surface-2 flex min-h-[60px] w-full items-center gap-3 border-b text-left"
    >
      <span className="flex flex-1 flex-col gap-0.5 py-2">
        <span className="text-[15.5px] font-bold">{label}</span>
        <span className="text-hint text-[12.5px]">{sub}</span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "flex h-7 w-12 flex-none items-center rounded-full px-[3px] transition-colors duration-200",
          on ? "bg-primary justify-end" : "bg-line-strong justify-start",
        )}
      >
        <span className="size-[22px] rounded-full bg-white" />
      </span>
    </button>
  );
}

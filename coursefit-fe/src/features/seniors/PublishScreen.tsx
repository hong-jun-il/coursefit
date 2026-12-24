"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import { useSearchParams } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { BottomBar } from "@/components/layout/BottomBar";
import { SubHeader } from "@/components/layout/SubHeader";
import { Button, Spinner } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { BackIcon, CloseIcon } from "@/components/ui/icons";
import { LoadError } from "@/components/ui/LoadError";
import { refresh } from "@/features/chat/cache";
import { roadmapApi } from "@/features/roadmap/api";
import { MainTag } from "@/features/roadmap/components/parts";
import { PickMainSheet } from "@/features/roadmap/components/RoadmapSheets";
import { useLeaveGuard } from "@/hooks/useLeaveGuard";
import { useRequireStudent } from "@/hooks/useRequireStudent";
import { useVisit } from "@/hooks/useVisit";
import { errorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/queryKeys";
import { toast } from "@/stores/toastStore";
import type {
  Career,
  Outcome,
  Recommend,
  SeniorCard,
  ShareSettings,
  ShareSettingsView,
} from "@/types/seniors";
import { cn } from "@/utils/cn";
import { seniorsApi } from "./api";
import { LinkIcon, linkKind } from "./components/links";
import { AdviceField, pickKey, PicksField, PicksSheet } from "./components/Advice";
import { SeniorCardView } from "./components/parts";

const OUTCOMES: Outcome[] = ["재학 중", "취업", "진학", "기타"];
const WORD_MAX = 20;
const LINKS_MAX = 3;

type CareerKey = Exclude<keyof Career, "links" | "word" | "picks">;
type CareerField = {
  key: CareerKey;
  label: string;
  /** 꼭 적을 칸인지(required), 비워도 되는 칸인지(optional). 없으면 아무 표시도 하지 않는다 */
  need?: "required" | "optional";
  placeholder?: string;
  /** 비운 채 저장했을 때의 안내 */
  missing?: string;
};

/** 진로마다 적는 칸. 재학 중이면 적을 것이 없다. */
const FIELDS: Record<Outcome, CareerField[]> = {
  "재학 중": [],
  취업: [
    { key: "company", label: "회사 이름", need: "optional" },
    {
      key: "role",
      label: "직무",
      need: "required",
      placeholder: "예: 앱 개발자",
      missing: "직무를 적어 주세요",
    },
  ],
  진학: [
    { key: "school", label: "학교", need: "optional" },
    {
      key: "major",
      label: "전공",
      need: "required",
      placeholder: "예: 인공지능",
      missing: "전공을 적어 주세요",
    },
  ],
  기타: [{ key: "note", label: "지금 하고 있는 일" }],
};

/** 후배에게 보일 머리말. 서버(app/rules/seniors.py의 card)와 같은 규칙으로, 저장하기 전에 미리 보여준다. */
function preview(
  { career, outcome }: ShareSettings,
  view: ShareSettingsView,
): Pick<SeniorCard, "cohort" | "result" | "job" | "place"> {
  const cohort = `${String(view.cohort % 100).padStart(2, "0")}학번`;
  switch (outcome) {
    case "재학 중":
      return { cohort, result: "재학 중", job: `${view.year}학년 ${view.term}학기`, place: null };
    case "취업":
      return { cohort, result: "취업", job: career.role, place: career.company };
    case "진학":
      return { cohort, result: "대학원", job: career.major, place: career.school };
    case "기타":
      return { cohort, result: "기타", job: career.note, place: null };
  }
}

const pickKeys = (picks: Recommend[]) => picks.map(pickKey).join("\n");

/** 저장된 것과 달라졌는지. 지금 고른 진로에서 적는 칸만 본다 (다른 칸은 저장되지 않는다). */
function isChanged(form: ShareSettings, saved: ShareSettings): boolean {
  const text = (value: string | null) => value?.trim() ?? "";
  return (
    form.public !== saved.public ||
    form.outcome !== saved.outcome ||
    form.show.grades !== saved.show.grades ||
    form.show.chat !== saved.show.chat ||
    FIELDS[form.outcome].some(({ key }) => text(form.career[key]) !== text(saved.career[key])) ||
    form.career.links.join("\n") !== saved.career.links.join("\n") ||
    text(form.career.word) !== text(saved.career.word) ||
    pickKeys(form.career.picks) !== pickKeys(saved.career.picks)
  );
}

/** 4f 내 로드맵 공개: 후배에게 보이는 모습, 공개할 로드맵, 졸업 후 진로, 링크. */
export function PublishScreen() {
  const studentId = useRequireStudent();
  // "내 로드맵 공개하기"로 들어왔으면 공개 스위치를 켠 채로 시작한다. 저장을 눌러야 공개된다
  const params = useSearchParams();
  const publish = params.get("publish") === "1";
  // 내 로드맵에서 들어왔으면 내 로드맵으로 돌아간다
  const backHref = params.get("from") === "roadmap" ? "/roadmap" : "/roadmap/seniors";
  const visit = useVisit();
  const { data, error } = useQuery({
    queryKey: queryKeys.shareSettings,
    queryFn: seniorsApi.settings,
    enabled: Boolean(studentId),
  });
  return (
    // 데스크톱에서는 왼쪽에 입력, 오른쪽에 미리보기를 둔다 (시안 8d-2)
    <div
      data-wide
      className="bg-surface flex flex-1 flex-col lg:gap-[18px] lg:bg-transparent lg:px-7 lg:pt-6 lg:pb-7"
    >
      <div className="contents lg:hidden">
        <SubHeader title="내 로드맵 공개" backHref={backHref} />
      </div>
      {data ? (
        <SettingsForm
          key={`${publish}-${visit}`}
          view={data}
          publish={publish}
          backHref={backHref}
        />
      ) : error ? (
        <div className="px-5 pt-6">
          <LoadError error={error} />
        </div>
      ) : (
        <Spinner />
      )}
    </div>
  );
}

function SettingsForm({
  view,
  publish,
  backHref,
}: {
  view: ShareSettingsView;
  publish: boolean;
  backHref: string;
}) {
  const client = useQueryClient();
  // 저장하기 전까지 고치는 값
  const [form, setForm] = useState<ShareSettings>(() => ({
    public: view.public || publish,
    outcome: view.outcome,
    career: view.career,
    show: view.show,
  }));
  const [links, setLinks] = useState<LinkRow[]>(() =>
    view.career.links.map((url, id) => ({ id, url })),
  );
  // 저장을 눌러 봤는지. 그 뒤로는 꼭 적을 칸이 비어 있으면 알려 준다
  const [tried, setTried] = useState(false);
  const [picking, setPicking] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const adviceMissing = form.public && !form.career.word?.trim();

  const fields = FIELDS[form.outcome];
  const isMissing = (field: CareerField) =>
    form.public && field.need === "required" && !form.career[field.key]?.trim();
  const main = view.roadmaps.find((roadmap) => roadmap.main);
  const shownLinks = links.map((link) => link.url.trim()).filter(Boolean);
  const changed = isChanged({ ...form, career: { ...form.career, links: shownLinks } }, view);

  const guard = useLeaveGuard({ dirty: changed, backHref });

  const save = useMutation({
    mutationFn: seniorsApi.saveSettings,
    onSuccess: (saved) => {
      client.setQueryData(queryKeys.shareSettings, saved);
      // 서버가 다듬은 값(링크의 https:// 등)으로 맞춰야 저장하자마자 바뀐 것으로 보이지 않는다
      setForm({
        public: saved.public,
        outcome: saved.outcome,
        career: saved.career,
        show: saved.show,
      });
      setLinks(saved.career.links.map((url, id) => ({ id, url })));
      client.invalidateQueries({ queryKey: queryKeys.seniors });
      client.invalidateQueries({ queryKey: queryKeys.roadmap }); // 내 로드맵의 공개 표시
      void refresh(client, queryKeys.chatMe); // 후배 채팅을 받기 시작하면 웹소켓을 연다
      toast(
        saved.public === view.public
          ? saved.public
            ? "저장했어요"
            : "저장했어요. 로드맵은 공개하지 않았어요"
          : saved.public
            ? "로드맵을 공개했어요"
            : "로드맵 공개를 껐어요",
      );
    },
    onError: (e) => toast(errorMessage(e)),
  });
  const setMain = useMutation({
    mutationFn: roadmapApi.setMain,
    onSuccess: () => {
      setPicking(false);
      toast("로드맵을 변경했어요");
      client.invalidateQueries({ queryKey: queryKeys.seniors });
      client.invalidateQueries({ queryKey: queryKeys.roadmap });
      client.invalidateQueries({ queryKey: queryKeys.home });
    },
    onError: (e) => toast(errorMessage(e)),
  });

  const submit = () => {
    setTried(true);
    if (fields.some(isMissing) || adviceMissing) return;
    save.mutate({ ...form, career: { ...form.career, links: shownLinks } });
  };

  const more = (
    <Group>
      <SwitchRow
        label="과목별 성적"
        on={form.show.grades}
        onClick={() => setForm((f) => ({ ...f, show: { ...f.show, grades: !f.show.grades } }))}
      />
      <div className="border-surface-2 flex flex-col border-t">
        <SwitchRow
          label="후배 채팅 받기"
          on={form.show.chat}
          onClick={() => setForm((f) => ({ ...f, show: { ...f.show, chat: !f.show.chat } }))}
        />
      </div>
    </Group>
  );

  return (
    <>
      {/* 데스크톱의 머리: 돌아가기, 제목, 저장 (시안 8d-2). 휴대폰에서는 위의 헤더와 아래의 버튼이 맡는다 */}
      <div className="hidden flex-col gap-3.5 lg:flex">
        <Link
          href={backHref}
          className="flex items-center gap-1.5 self-start text-sm font-bold transition-opacity duration-150 hover:opacity-70"
        >
          <BackIcon size={18} />
          {backHref === "/roadmap" ? "내 로드맵" : "선배 로드맵"}
        </Link>
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-[25px] font-extrabold tracking-[-0.03em]">내 로드맵 공개</h1>
          <button
            type="button"
            onClick={submit}
            disabled={!changed || save.isPending}
            className="press bg-primary disabled:bg-line-strong h-[46px] flex-none rounded-xl px-[30px] text-[15.5px] font-bold text-white"
          >
            저장
          </button>
        </div>
      </div>
      <div className="flex flex-col px-4 pt-3 pb-6 lg:grid lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start lg:gap-8 lg:p-0">
        <section
          className={cn(
            "flex flex-col gap-2 transition-opacity duration-200 lg:sticky lg:top-6 lg:order-2",
            !form.public && "opacity-40",
          )}
        >
          <h2 className="text-muted px-1 pt-1 text-[13.5px] font-bold">
            {form.public ? "후배에게 이렇게 보여요" : "공개하면 이렇게 보여요"}
          </h2>
          <SeniorCardView
            card={{
              ...preview(form, view),
              word: form.career.word?.trim() || null,
              picks: form.career.picks.map((pick) => pick.name),
              tracks: view.tracks,
            }}
            aside={
              shownLinks.length > 0 && (
                <span className="flex flex-none gap-2 pt-0.5">
                  {links
                    .filter((link) => link.url.trim())
                    .map((link) => (
                      <LinkIcon key={link.id} kind={linkKind(link.url)} size={20} />
                    ))}
                </span>
              )
            }
          />
        </section>
        <div className="flex min-w-0 flex-col lg:order-1 lg:-mt-5">
          <div className="flex flex-col lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
            <div className="flex flex-col">
              <GroupTitle>공개</GroupTitle>
              <Group>
                <SwitchRow
                  label="로드맵 공개"
                  sub={form.public ? "랭킹에 익명으로 보여요" : "지금은 나만 볼 수 있어요"}
                  on={form.public}
                  onClick={() => setForm((f) => ({ ...f, public: !f.public }))}
                />
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setPicking(true)}
                  className="border-surface-2 flex min-h-[60px] items-center gap-3 border-t py-2.5 text-left transition-opacity duration-150 active:opacity-60"
                >
                  <span className="flex-none text-[15.5px] font-bold">공개할 로드맵</span>
                  <span
                    className={cn(
                      "flex min-w-0 flex-1 items-center justify-end gap-1.5 text-[15px] font-bold",
                      !form.public && "text-hint",
                    )}
                  >
                    <span className="truncate">{main?.name}</span>
                    <MainTag />
                    <span aria-hidden="true" className="text-muted text-[17px] font-medium">
                      ›
                    </span>
                  </span>
                </button>
              </Group>
            </div>
            {/* 데스크톱에서는 "더 보여주기"가 "공개" 옆에 온다 */}
            {form.public && (
              <div className="hidden flex-col lg:flex">
                <GroupTitle>더 보여주기</GroupTitle>
                {more}
              </div>
            )}
          </div>

          {/* 공개를 끄면 진로는 흐려져 고칠 수 없고, 그 아래는 접힌다 */}
          <div
            inert={!form.public}
            className={cn(
              "flex flex-col transition-opacity duration-200",
              !form.public && "opacity-40",
            )}
          >
            <GroupTitle>졸업 후 진로</GroupTitle>
            <Group>
              <div className="py-3">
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
                      onClick={() => {
                        setTried(false);
                        setForm((f) => ({ ...f, outcome: o }));
                      }}
                      className={cn(
                        "h-10 flex-1 rounded-[10px] text-sm transition-colors duration-200",
                        o === form.outcome
                          ? "bg-white font-bold shadow-[0_1px_2px_rgba(3,46,110,0.08)]"
                          : "text-muted font-semibold",
                      )}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </div>
              {fields.map((field) => (
                <Field
                  key={field.key}
                  field={field}
                  value={form.career[field.key] ?? ""}
                  error={tried && isMissing(field) ? field.missing : undefined}
                  onChange={(value) =>
                    setForm((f) => ({ ...f, career: { ...f.career, [field.key]: value } }))
                  }
                />
              ))}
            </Group>
            <GroupTitle>후배에게 한마디</GroupTitle>
            <Group>
              <AdviceField
                value={form.career.word ?? ""}
                error={tried && adviceMissing ? "조언 한 줄을 적어 주세요" : undefined}
                onChange={(word) => setForm((f) => ({ ...f, career: { ...f.career, word } }))}
              />
              <PicksField
                picks={form.career.picks}
                canAdd={view.candidates.length > 0}
                onAdd={() => setChoosing(true)}
                onRemove={(pick) =>
                  setForm((f) => ({
                    ...f,
                    career: {
                      ...f.career,
                      picks: f.career.picks.filter((p) => pickKey(p) !== pickKey(pick)),
                    },
                  }))
                }
              />
            </Group>
          </div>
          {form.public && (
            <>
              <GroupTitle>링크 · {LINKS_MAX}개까지</GroupTitle>
              <LinkFields links={links} onChange={setLinks} />
              <div className="flex flex-col lg:hidden">
                <GroupTitle>더 보여주기</GroupTitle>
                {more}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="contents lg:hidden">
        <BottomBar>
          <Button onClick={submit} disabled={!changed || save.isPending}>
            저장
          </Button>
        </BottomBar>
      </div>

      <AnimatePresence>
        {picking && (
          <PickMainSheet
            key="pick"
            roadmaps={view.roadmaps}
            pending={setMain.isPending}
            onPick={(id) => setMain.mutate(id)}
            onClose={() => setPicking(false)}
          />
        )}
        {choosing && (
          <PicksSheet
            key="picks"
            candidates={view.candidates}
            initial={form.career.picks}
            onPick={(picks) => {
              setForm((f) => ({ ...f, career: { ...f.career, picks } }));
              setChoosing(false);
            }}
            onClose={() => setChoosing(false)}
          />
        )}
        {guard.asking && (
          <ConfirmDialog
            key="leave"
            title="저장하지 않고 나갈까요?"
            body="바꾼 내용이 저장되지 않았어요."
            confirmLabel="나가기"
            pending={false}
            onConfirm={guard.leave}
            onClose={guard.stay}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function GroupTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-muted px-1 pt-5 pb-2 text-[13.5px] font-bold">{children}</h2>;
}

/** 흰 카드 하나에 모은 줄들. */
function Group({ children }: { children: ReactNode }) {
  return <div className="flex flex-col rounded-[18px] bg-white px-4">{children}</div>;
}

/** 진로 칸 하나: 작은 이름과 회색 입력칸. */
function Field({
  field,
  value,
  error,
  onChange,
}: {
  field: CareerField;
  value: string;
  /** 비운 채 저장했을 때의 안내 */
  error?: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="border-surface-2 flex flex-col gap-1.5 border-t pt-3 pb-3.5">
      <div className="text-muted flex justify-between text-[13px] font-semibold">
        <label htmlFor={id}>
          {field.label}
          {field.need === "optional" && <span className="text-hint font-medium"> 선택</span>}
          {field.need === "required" && (
            <span aria-hidden="true" className="text-danger">
              {" "}
              *
            </span>
          )}
        </label>
        <span className="font-medium tabular-nums">
          {value.length} / {WORD_MAX}
        </span>
      </div>
      <input
        id={id}
        value={value}
        maxLength={WORD_MAX}
        placeholder={field.placeholder}
        required={field.need === "required"}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          "placeholder:text-hint h-12 w-full rounded-xl border-2 px-3 text-base font-semibold transition-colors duration-200 outline-none placeholder:font-normal",
          error
            ? "border-danger bg-white"
            : "bg-surface focus:border-primary border-transparent focus:bg-white",
        )}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-danger text-[13px] font-semibold">
          {error}
        </p>
      )}
    </div>
  );
}

/** 링크 한 줄. id는 화면에서 줄을 구분하는 값이다 */
type LinkRow = { id: number; url: string };

const linkRow = "border-surface-2 flex min-h-[52px] items-center gap-2.5 border-t first:border-t-0";

/** 공개용 링크 세 줄까지. 주소를 보고 아이콘을 붙인다. */
function LinkFields({
  links,
  onChange,
}: {
  links: LinkRow[];
  onChange: (links: LinkRow[]) => void;
}) {
  const nextId = Math.max(-1, ...links.map((link) => link.id)) + 1;
  return (
    <Group>
      {links.map((link, i) => (
        <div key={link.id} className={linkRow}>
          <LinkIcon kind={linkKind(link.url)} size={20} />
          <input
            type="url"
            inputMode="url"
            autoCapitalize="none"
            // "+ 링크 추가"로 새로 생긴 줄이면 바로 적게 한다
            autoFocus={!link.url}
            aria-label={`링크 ${i + 1}`}
            placeholder="github.com/..."
            value={link.url}
            maxLength={200}
            onChange={(event) =>
              onChange(links.map((l) => (l.id === link.id ? { ...l, url: event.target.value } : l)))
            }
            className="placeholder:text-hint min-h-11 min-w-0 flex-1 bg-transparent text-base font-semibold outline-none placeholder:font-normal"
          />
          <button
            type="button"
            aria-label={`링크 ${i + 1} 지우기`}
            onClick={() => onChange(links.filter((l) => l.id !== link.id))}
            className="text-muted flex size-10 flex-none items-center justify-center"
          >
            <CloseIcon size={16} />
          </button>
        </div>
      ))}
      {links.length < LINKS_MAX && (
        <button
          type="button"
          onClick={() => onChange([...links, { id: nextId, url: "" }])}
          className={cn(
            linkRow,
            "text-primary text-[15px] font-bold transition-opacity duration-150 active:opacity-60",
          )}
        >
          + 링크 추가
        </button>
      )}
    </Group>
  );
}

/** 켜고 끄는 줄. */
function SwitchRow({
  label,
  sub,
  on,
  onClick,
}: {
  label: string;
  sub?: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className="flex min-h-[60px] items-center gap-3 py-2.5 text-left"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15.5px] font-bold">{label}</span>
        {sub && <span className="text-muted text-[12.5px]">{sub}</span>}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "flex h-8 w-[52px] flex-none items-center rounded-full p-[3px] transition-colors duration-200",
          on ? "bg-primary" : "bg-line-strong",
        )}
      >
        <span
          className={cn(
            "size-[26px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.15)] transition-transform duration-200",
            on && "translate-x-5",
          )}
        />
      </span>
    </button>
  );
}

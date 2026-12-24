"use client";

import { useVisit } from "@/hooks/useVisit";
import { useAdmin } from "../components/AdminFrame";
import { LineTabs, TabbedPage } from "../components/parts";
import { useAddress } from "../components/useAddress";
import { useLeave } from "../components/useUnsaved";
import { CommonRules } from "./CommonRules";
import { UnitRules } from "./UnitRules";

type Tab = "common" | "units";

/**
 * 졸업요건 (시안 A1, A1-3). 학번마다 다른 공통 요건과, 트랙마다 다른 졸업 인증을 탭으로 나눈다.
 * 단과대 관리자는 맡은 단과대의 졸업 인증만 고치므로 그 탭이 먼저 열리고, 공통 요건은 보기만 한다.
 */
export function GraduationScreen() {
  const me = useAdmin();
  const [params, address] = useAddress();
  const leave = useLeave();
  const visit = useVisit();
  const first: Tab = me.role === "all" ? "common" : "units";
  const asked = params.get("tab");
  const tab: Tab = asked === "common" || asked === "units" ? asked : first;
  return (
    <TabbedPage
      title="졸업요건"
      bar={
        <LineTabs
          label="졸업요건 구분"
          value={tab}
          onChange={(id) => leave(() => address({ tab: id, unit: null }))}
          tabs={[
            { id: "common", label: "공통 요건", locked: me.role !== "all" },
            { id: "units", label: "학부별 요건" },
          ]}
        />
      }
    >
      {/* 다른 메뉴에 다녀오면 고치던 상태로 남아 있지 않게 처음부터 그린다 */}
      {tab === "common" ? <CommonRules key={visit} /> : <UnitRules key={visit} />}
    </TabbedPage>
  );
}

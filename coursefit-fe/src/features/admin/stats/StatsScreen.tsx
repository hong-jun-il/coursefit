"use client";

import { LineTabs, TabbedPage } from "../components/parts";
import { useAddress } from "../components/useAddress";
import { Activities } from "./Activities";
import { TrackPairs } from "./TrackPairs";

type Tab = "tracks" | "activities";

/** 학생 통계 (시안 A12). 5명이 안 되는 수는 누구인지 짐작할 수 있어 보이지 않는다. */
export function StatsScreen() {
  const [params, address] = useAddress();
  const tab: Tab = params.get("tab") === "activities" ? "activities" : "tracks";
  return (
    <TabbedPage
      title="학생 통계"
      bar={
        <LineTabs
          label="통계 종류"
          value={tab}
          // 학번과 단과대는 두 탭이 함께 쓰므로 그대로 둔다
          onChange={(id) =>
            address({ tab: id === "tracks" ? null : id, division: null, unit: null, lane: null })
          }
          tabs={[
            { id: "tracks", label: "트랙 조합" },
            { id: "activities", label: "학기별 활동" },
          ]}
        />
      }
    >
      {tab === "tracks" ? <TrackPairs /> : <Activities />}
    </TabbedPage>
  );
}

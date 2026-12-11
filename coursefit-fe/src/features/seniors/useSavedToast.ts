import { useRouter } from "next/navigation";
import { useSeniorsTabStore } from "@/stores/seniorsTabStore";
import { toast, useToastStore } from "@/stores/toastStore";

const SENIORS = "/roadmap/seniors";

/** 로드맵을 저장했을 때의 안내. 저장하면 저장함으로 가는 버튼과 함께 띄우고, 취소하면 떠 있던 안내를 내린다. */
export function useSavedToast() {
  const router = useRouter();
  const setTab = useSeniorsTabStore((state) => state.setTab);
  return (saved: boolean) => {
    if (!saved) {
      useToastStore.getState().hide();
      return;
    }
    toast("저장함에 담았어요", {
      label: "보기",
      onClick: () => {
        setTab("saved");
        if (window.location.pathname !== SENIORS) router.push(SENIORS);
      },
    });
  };
}

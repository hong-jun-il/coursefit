import { create } from "zustand";

/** 토스트 오른쪽에 두는 버튼 하나 (예: 되돌리기) */
export type ToastAction = { label: string; onClick: () => void };

type ToastState = {
  /** 지금 보여줄 글. 없으면 null */
  message: string | null;
  action: ToastAction | null;
  /** 같은 글을 다시 띄워도 새로 뜬 것으로 알 수 있게 올리는 번호 */
  id: number;
  show: (message: string, action?: ToastAction) => void;
  hide: () => void;
};

/**
 * 화면 아래에서 잠깐 올라오는 안내(토스트)의 상태.
 * 토스트는 앱 전체에 한 번만 그려지고, 어느 화면에서든 이 값만 바꾼다.
 */
export const useToastStore = create<ToastState>((set) => ({
  message: null,
  action: null,
  id: 0,
  show: (message, action) =>
    set((state) => ({ message, action: action ?? null, id: state.id + 1 })),
  hide: () => set({ message: null, action: null }),
}));

/** 컴포넌트 밖이나 이벤트 핸들러에서 토스트를 띄운다. action을 주면 오른쪽에 버튼을 둔다. */
export function toast(message: string, action?: ToastAction): void {
  useToastStore.getState().show(message, action);
}

/** 시안에는 있지만 아직 만들지 않은 기능을 눌렀을 때의 안내. */
export function toastSoon(): void {
  toast("이 기능은 준비 중이에요.");
}

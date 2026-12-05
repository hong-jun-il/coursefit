import { create } from "zustand";

type ToastState = {
  /** 지금 보여줄 글. 없으면 null */
  message: string | null;
  /** 같은 글을 다시 띄워도 새로 뜬 것으로 알 수 있게 올리는 번호 */
  id: number;
  show: (message: string) => void;
  hide: () => void;
};

/**
 * 화면 아래에서 잠깐 올라오는 안내(토스트)의 상태.
 * 토스트는 앱 전체에 한 번만 그려지고, 어느 화면에서든 이 값만 바꾼다.
 */
export const useToastStore = create<ToastState>((set) => ({
  message: null,
  id: 0,
  show: (message) => set((state) => ({ message, id: state.id + 1 })),
  hide: () => set({ message: null }),
}));

/** 컴포넌트 밖이나 이벤트 핸들러에서 토스트를 띄운다. */
export function toast(message: string): void {
  useToastStore.getState().show(message);
}

/** 시안에는 있지만 아직 만들지 않은 기능을 눌렀을 때의 안내. */
export function toastSoon(): void {
  toast("이 기능은 준비 중이에요.");
}

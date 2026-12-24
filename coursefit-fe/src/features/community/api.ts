import { api } from "@/lib/api";
import type {
  CommunityMe,
  FeedView,
  LikeResult,
  MineTab,
  MineView,
  NicknameProblem,
  Photo,
  PostDetail,
  PostInput,
  ReportTarget,
  TracksView,
} from "@/types/community";

const post = (path: string, body?: unknown) =>
  api<{ id: number }>(`/community${path}`, { method: "POST", body });

export const communityApi = {
  tracks: () => api<TracksView>("/community/tracks"),
  feed: (track: string | null, before: number | null) => {
    const query = new URLSearchParams();
    if (track) query.set("track", track);
    if (before !== null) query.set("before", String(before));
    return api<FeedView>(`/community/posts?${query}`);
  },
  mine: (tab: MineTab) => api<MineView>(`/community/mine?tab=${tab}`),
  post: (id: number) => api<PostDetail>(`/community/posts/${id}`),
  write: (body: PostInput) => post("/posts", body),
  edit: (id: number, body: PostInput) =>
    api<{ id: number }>(`/community/posts/${id}`, { method: "PUT", body }),
  remove: (id: number) => post(`/posts/${id}/remove`),
  like: (id: number, on: boolean) =>
    api<LikeResult>(`/community/posts/${id}/like`, { method: "PUT", body: { on } }),
  bookmark: (id: number, on: boolean) =>
    api<{ bookmarked: boolean }>(`/community/posts/${id}/bookmark`, {
      method: "PUT",
      body: { on },
    }),
  comment: (postId: number, body: string, parentId: number | null, anonymous: boolean) =>
    post(`/posts/${postId}/comments`, { body, parent_id: parentId, anonymous }),
  editComment: (id: number, body: string) =>
    api<{ id: number }>(`/community/comments/${id}`, { method: "PUT", body: { body } }),
  removeComment: (id: number) => post(`/comments/${id}/remove`),
  likeComment: (id: number, on: boolean) =>
    api<LikeResult>(`/community/comments/${id}/like`, { method: "PUT", body: { on } }),
  report: (target: ReportTarget, reason: string, detail: string) =>
    post("/reports", { ...target, reason, detail }),
  uploadPhoto: (file: Blob) => api<Photo>("/community/photos", { method: "POST", body: file }),
  removePhoto: (id: string) => post(`/photos/${id}/remove`),
  me: () => api<CommunityMe>("/community/me"),
  uploadAvatar: (file: Blob) =>
    api<CommunityMe>("/community/avatar", { method: "POST", body: file }),
  removeAvatar: () => api<CommunityMe>("/community/avatar/remove", { method: "POST" }),
  checkNickname: (name: string) =>
    api<{ problem: NicknameProblem | null }>(
      `/community/nickname?${new URLSearchParams({ name })}`,
    ),
  setNickname: (nickname: string) =>
    api<CommunityMe>("/community/nickname", { method: "PUT", body: { nickname } }),
};

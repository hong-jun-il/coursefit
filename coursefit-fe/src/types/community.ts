/** 백엔드(coursefit-be) 응답 형태. app/api/community.py와 맞춰 둔다. */

export type TrackName = { id: string; name: string };

export type TracksView = {
  /** 글을 쓸 수 있는 내 트랙. 트랙을 정하지 않은 1학년은 비어 있다 */
  mine: TrackName[];
  others: (TrackName & { college: string })[];
};

export type PostCard = {
  id: number;
  track: TrackName;
  title: string;
  excerpt: string;
  /** 쓴 사람의 입학 연도 (예: 24학번) */
  author: string;
  /** 쓴 사람의 닉네임. 익명으로 썼으면 비어 있다 */
  nickname: string | null;
  created_at: string;
  comments: number;
  likes: number;
  /** 첫 사진. 사진이 없는 글은 비어 있다 */
  photo_url: string | null;
  photo_count: number;
};

export type FeedView = { popular: PostCard[]; items: PostCard[]; next: number | null };

export type MineTab = "written" | "commented" | "liked" | "bookmarked";

/** new: 내 글에 아직 보지 않은 댓글이 있다 */
export type MineView = { items: (PostCard & { new: boolean; mine: boolean })[] };

export type Photo = { id: string; url: string; width: number; height: number };

export type Reply = {
  id: number;
  deleted: boolean;
  author: string | null;
  /** 지운 댓글, 익명 글에 글쓴이가 단 댓글은 비어 있다 */
  nickname: string | null;
  /** 프로필 사진. 비어 있으면 상상부기를 보여준다 */
  avatar_url: string | null;
  /** 글쓴이가 단 댓글 */
  by_writer: boolean;
  mine: boolean;
  body: string;
  created_at: string;
  likes: number;
  liked: boolean;
};

export type Comment = Reply & { replies: Reply[] };

export type PostDetail = PostCard & {
  body: string;
  anonymous: boolean;
  /** 글쓴이의 프로필 사진. 익명 글이거나 올린 사진이 없으면 비어 있다 */
  avatar_url: string | null;
  mine: boolean;
  liked: boolean;
  /** 내가 북마크했는지. 북마크한 사람 수는 오지 않는다 */
  bookmarked: boolean;
  popular: boolean;
  photos: Photo[];
  thread: Comment[];
};

export type PostInput = {
  track_id: string;
  title: string;
  body: string;
  photo_ids: string[];
  anonymous: boolean;
};

/** 커뮤니티에서의 나 (6e 맨 위, MY의 커뮤니티 칸). */
export type CommunityMe = {
  /** 처음 로그인할 때 서버가 지어 준다 (예: 근엄한 날치) */
  nickname: string;
  /** 내 프로필 사진. 비어 있으면 상상부기를 보여준다 */
  avatar_url: string | null;
  /** 내 입학 연도 (예: 24학번) */
  author: string;
  /** 이때부터 닉네임을 바꿀 수 있다. 받은 이름을 아직 바꾸지 않았으면 비어 있다 (바로 바꿀 수 있다) */
  changeable_at: string | null;
};

/** 쓸 수 없는 닉네임의 까닭. 비어 있으면 쓸 수 있다 */
export type NicknameProblem = "short" | "long" | "chars" | "reserved" | "taken";

export type ReportTarget = { kind: "post" | "comment"; id: number };

export type LikeResult = { liked: boolean; likes: number };

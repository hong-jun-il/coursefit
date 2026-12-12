import { getStudentId } from "./session";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Options = { method?: "GET" | "POST" | "PUT"; body?: unknown };

/** FastAPI 호출. 주소는 항상 /api로 시작하고 Next.js rewrites가 백엔드로 넘긴다. */
export async function api<T>(path: string, { method = "GET", body }: Options = {}): Promise<T> {
  const studentId = getStudentId();
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      // 파일(사진)은 그대로 보내고, 나머지는 JSON으로 보낸다
      "Content-Type":
        body instanceof Blob ? body.type || "application/octet-stream" : "application/json",
      ...(studentId ? { "X-Student-Id": studentId } : {}),
    },
    body: body === undefined || body instanceof Blob ? body : JSON.stringify(body),
  });
  if (!res.ok) {
    let message = "요청을 처리하지 못했어요. 잠시 뒤에 다시 시도해 주세요.";
    try {
      const data = (await res.json()) as { detail?: unknown };
      if (typeof data.detail === "string") message = data.detail;
    } catch {
      // 본문이 JSON이 아니면 기본 문구를 쓴다.
    }
    throw new ApiError(res.status, message);
  }
  return (await res.json()) as T;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "알 수 없는 오류가 났어요.";
}

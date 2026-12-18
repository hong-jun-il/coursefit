import { getStudentId } from "./session";

/** 화면에 그대로 보여도 되는 오류. status는 응답 코드이고, 서버에 닿지 못했으면 0이다. */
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
  const request: RequestInit = {
    method,
    headers: {
      // 파일(사진)은 그대로 보내고, 나머지는 JSON으로 보낸다
      "Content-Type":
        body instanceof Blob ? body.type || "application/octet-stream" : "application/json",
      ...(studentId ? { "X-Student-Id": studentId } : {}),
    },
    body: body === undefined || body instanceof Blob ? body : JSON.stringify(body),
  };
  let res: Response;
  try {
    res = await fetch(`/api${path}`, request);
  } catch {
    // 브라우저가 주는 문구는 영어("Failed to fetch")라 그대로 보이지 않게 바꾼다
    throw new ApiError(0, "연결이 끊겼어요. 인터넷을 확인하고 다시 시도해 주세요.");
  }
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

/** 화면에 보일 오류 문구. 뜻하지 않은 오류의 영어 문구는 보여주지 않는다. */
export function errorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : "문제가 생겼어요. 잠시 뒤에 다시 시도해 주세요.";
}

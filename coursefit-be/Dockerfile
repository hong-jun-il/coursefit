# 백엔드 이미지. uv로 의존성을 설치하고 소스를 담아 uvicorn으로 띄운다.
# 빌드: (coursefit-be에서) docker build -t coursefit-be:local .

FROM python:3.12-slim AS build
WORKDIR /app
# 바이트코드를 미리 만들어 첫 응답을 빠르게 하고, 심링크 대신 복사로 .venv를 독립시킨다.
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/app/.venv
RUN pip install --no-cache-dir uv
# 의존성만 먼저 설치하면, 소스만 바뀔 때 이 층을 캐시에서 재사용한다.
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
# 프로젝트 자체는 패키지로 설치하지 않는다. /app을 작업 폴더로 두고 app 패키지를 그대로 불러온다.
COPY app ./app
COPY data ./data

FROM python:3.12-slim
WORKDIR /app
# 루트가 아닌 사용자로 돌린다.
RUN useradd --system --uid 10001 appuser
COPY --from=build /app /app
ENV PATH="/app/.venv/bin:$PATH"
# 어느 커밋에서 난 에러인지 Sentry에 남긴다. 커밋마다 바뀌니 캐시를 깨지 않게 뒤에 둔다.
ARG RELEASE=""
ENV SENTRY_RELEASE=$RELEASE
USER appuser
EXPOSE 8000
# 운영에서는 --reload를 쓰지 않는다. DATABASE_URL은 환경 변수로 넣는다.
# 채팅(웹소켓)은 1,000자까지라 16KB보다 큰 메시지는 받지 않고, 짧은 글이라 압축도 하지 않는다 (연결마다 메모리가 든다).
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", \
  "--ws-max-size", "16384", "--ws-per-message-deflate", "false"]

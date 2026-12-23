# 쿠버네티스로 백엔드 올리기

백엔드(FastAPI), PostgreSQL, Redis를 쿠버네티스에 올린다. 단일 노드(k3s)나 로컬(kind) 기준이다.
운영이 아니라 **공부·연습용**이다. 지금 `docker-compose.yml`로도 똑같이 돌아간다.

## 파일

| 파일                       | 무엇                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------- |
| `../../Dockerfile`         | 백엔드 이미지 (coursefit-be 폴더에 있다)                                                 |
| `00-namespace.yaml`        | 네임스페이스 `coursefit`                                                                 |
| `20-secret.example.yaml`   | DB·Redis 계정과 접속 주소. 로컬(kind) 연습용. 운영 서버는 `../secrets`가 금고에서 만든다 |
| `30-postgres.yaml`         | PostgreSQL StatefulSet + PVC + Service                                                   |
| `35-redis.yaml`            | Redis Deployment + Service (디스크에 쓰지 않는다)                                        |
| `40-backend.yaml`          | 백엔드 Deployment + Service (DB 대기 포함)                                               |
| `45-traefik.yaml`          | Traefik 설정: https로 돌리기, 인증서 자동 발급 (k3s 전용)                                |
| `50-ingress.yaml`          | 바깥 요청을 백엔드로. `/api`만 연다 (k3s Traefik)                                        |
| `60-collect.yaml`          | 비교과 수집 CronJob (매일 05:00, 12:00)                                                  |
| `62-collect-lectures.yaml` | 개설 강의 수집 CronJob (매일 04:30. 실패하면 05:30, 06:30에 다시)                        |
| `65-clean-photos.yaml`     | 쓰지 않는 커뮤니티 사진 정리 CronJob (매일 04:30)                                        |
| `70-network-policy.yaml`   | 파드마다 통신할 수 있는 곳 (NetworkPolicy)                                               |

`compose`와의 대응: `db` → `30-postgres`, `redis` → `35-redis`, `be` → `40-backend`, `environment` → Secret, 외부 포트 → Ingress.

## 1~2. 이미지

**운영 서버(k3s)는 손으로 넣지 않는다.** `main`에 머지되면 `.github/workflows/backend-ci.yml`의 `deploy` 작업이
arm64 이미지를 `ghcr.io/hong-jun-il/coursefit-be:<커밋 7자리>`로 올리고, 그 태그를 `kustomization.yaml`의
`newTag`에 적는 PR을 만들어 바로 머지한다 (`main`은 PR로만 바뀐다). 서버의 ArgoCD가 `main`을 보고 반영한다
(`../argocd/application.yaml`). 되돌리려면 그 봇 PR의 커밋을 revert한다.

**로컬(kind)에서 연습할 때**는 이미지를 직접 넣고, 태그를 그 이미지로 바꿔 적용한다.

```bash
cd coursefit-be
docker build -t ghcr.io/hong-jun-il/coursefit-be:dev .
kind load docker-image ghcr.io/hong-jun-il/coursefit-be:dev
cd deploy/k8s && kustomize edit set image coursefit-be=ghcr.io/hong-jun-il/coursefit-be:dev   # 이 변경은 커밋하지 않는다
```

## 3. 비밀번호 넣기

**운영 서버(k3s)**: 비밀 값은 OCI Vault(`coursefit-secrets`)에 있고, External Secrets가 쿠버네티스 Secret으로 만든다.
무슨 비밀이 어디서 오는지는 [`../secrets`](../secrets)에 있다. 값은 깃에 없다.

| Secret (네임스페이스)          | 금고의 비밀        | 금고에 넣는 JSON의 키                                    |
| ------------------------------ | ------------------ | -------------------------------------------------------- |
| `coursefit-db` (coursefit)     | `coursefit-db`     | `POSTGRES_PASSWORD`, `REDIS_PASSWORD`                    |
| `coursefit-sentry` (coursefit) | `coursefit-sentry` | `SENTRY_DSN`                                             |
| `coursefit-photos` (coursefit) | `coursefit-photos` | `PHOTO_ENDPOINT`, `PHOTO_ACCESS_KEY`, `PHOTO_SECRET_KEY` |
| `grafana-admin` (monitoring)   | `grafana-admin`    | `admin-password`                                         |

값을 바꾸려면 OCI 콘솔에서 그 비밀의 새 버전을 만든다. 한 시간 안에 Secret이 따라 바뀌고, 환경 변수는 파드가 다시 뜰 때 읽는다.
DB 비밀번호는 금고만 바꾸면 접속이 끊긴다 (`../secrets/coursefit-db.yaml` 참고).

처음 한 번 준비하기:

1. `infra/bootstrap`을 적용해 금고와 서버의 읽기 권한을 만든다 ([infra/README.md](../../../infra/README.md)).
2. OCI 콘솔에서 금고에 위 표의 비밀 네 개를 만든다. 암호화 키는 `coursefit-secrets`, 내용은 JSON 한 줄이다.
   사진 키는 `coursefit-photos` 사용자의 Customer Secret Key로 발급한다.
3. External Secrets를 설치하고 금고 연결을 넣는다 (저장소 맨 위에서).
   ```bash
   kubectl apply -f coursefit-be/deploy/argocd/external-secrets.yaml
   sed "s|<금고 OCID>|$(terraform -chdir=infra/bootstrap output -raw vault_id)|" \
     coursefit-be/deploy/secrets/cluster-secret-store.yaml | kubectl apply -f -
   kubectl get clustersecretstore oci-vault   # READY True
   kubectl apply -f coursefit-be/deploy/argocd/secrets.yaml
   kubectl get externalsecret -A               # 모두 SecretSynced
   ```

**로컬(kind)**: 금고에 닿을 서버 신원이 없으니 Secret을 손으로 넣는다.

```bash
cp deploy/k8s/20-secret.example.yaml deploy/k8s/20-secret.yaml
# 20-secret.yaml 을 열어 비밀번호 두 곳(POSTGRES_PASSWORD, DATABASE_URL)을 같은 값으로 바꾼다.
# Redis 비밀번호 두 곳(REDIS_PASSWORD, REDIS_URL)도 같은 값으로 바꾼다.
# 이 파일은 .gitignore에 있어 깃에 올라가지 않는다.
```

## 4. 올리기

네임스페이스를 먼저 넣는다. 나머지는 묶음(kustomization)으로 올린다.
`40-backend.yaml`만 따로 `apply -f` 하면 이미지 주소가 바뀌지 않아 받지 못한다.

```bash
kubectl apply -f deploy/k8s/00-namespace.yaml
kubectl apply -f deploy/k8s/20-secret.yaml   # 로컬(kind)만. 운영 서버는 3번의 금고에서 온다
```

- **운영 서버**: `kubectl apply -f deploy/argocd/application.yaml` 한 번이면 ArgoCD가 나머지를 올린다.
- **로컬(kind)**: `kubectl apply -k deploy/k8s` (위 1~2에서 태그를 바꾼 상태로. `45-traefik.yaml`은 k3s 전용이라 이것만 실패하는데 무시해도 된다)

확인:

```bash
kubectl -n coursefit get pods          # postgres-0, redis-..., backend-... 모두 Running
kubectl -n coursefit logs deploy/backend
```

## 5. 열어 보기

- **운영 서버**: `https://somap.co.kr/api/...`. 도메인을 바꾸려면 DNS를 노드 IP로 맞춘 뒤 `50-ingress.yaml`의 host와 `40-backend.yaml`의 `CHAT_SOCKET_URL`을 고친다. 인증서를 받으려면 80과 443이 바깥에 열려 있어야 한다.
- **도메인이 없으면**(로컬 연습): 포트 포워딩으로 바로 본다.
  ```bash
  kubectl -n coursefit port-forward svc/backend 8000:8000
  curl localhost:8000/health
  ```

## 6. 모니터링 (Grafana)

`../argocd/monitoring.yaml`이 Prometheus와 Grafana를 `monitoring` 네임스페이스에 설치한다. 인터넷에는 열지 않는다.
설치 전에 Grafana 비밀번호를 Secret으로 먼저 만든다 (방법은 그 파일 맨 위에 있다).

로그는 `../argocd/logging.yaml`이 Loki와 Alloy를 설치해 모은다(백엔드, 비교과 수집, Traefik, 7일 보관). `monitoring.yaml` 다음에 적용한다.
Grafana의 Explore에서 Loki를 고르고 `{app="backend"}`로 찾는다.

서버에서 포트를 열어 두고(켜 둔 채로), 내 컴퓨터에서 SSH 터널로 이어 `http://localhost:3001`을 연다.

```bash
sudo kubectl -n monitoring port-forward svc/monitoring-grafana 3001:80   # 서버에서
ssh -L 3001:localhost:3001 <서버>                                         # 내 컴퓨터에서
```

## 알아 둘 것

- **시작할 때 테이블을 만든다.** 백엔드가 뜨면서 없는 테이블을 만든다(`app/main.py`). 학생 행은 학생이 로그인할 때 생긴다.
- **백엔드 파드는 2개다.** 배포할 때는 새 파드가 준비된 뒤 옛 파드를 내리고, 옛 파드는 꺼지기 전에 10초 기다린다(`preStop`). 서버는 한 대라서 서버 자체가 꺼지면 둘 다 멈춘다.
- **로그인은 종정시 계정으로만 된다.** `40-backend.yaml`에 `JONGJEONGSI_LOGIN=on`이 들어 있다. 빼면 아무도 로그인할 수 없다.
- **종정시 세션은 Redis에 있다.** 종정시로 로그인한 학생의 이름·과목·성적은 Redis 메모리에만 있고 디스크에 쓰지 않는다. 백엔드를 다시 올려도 로그인이 유지되지만, Redis 파드가 다시 뜨면 모두 풀린다. 전에 만든 Secret에 `REDIS_PASSWORD`, `REDIS_URL`이 없으면 백엔드와 Redis 파드가 뜨지 않으니 Secret부터 다시 넣는다.
- **채팅 웹소켓은 브라우저가 이 서버에 바로 붙는다.** 화면은 Vercel에 있고 `/api`는 Vercel을 거쳐 오지만, 웹소켓은 거쳐 오지 못한다. 백엔드가 `CHAT_SOCKET_URL`의 주소를 화면에 알려 준다. 로컬에서는 비워 둔다 (Next.js 개발 서버는 웹소켓도 넘겨준다). 배포할 때 연결이 한 번 끊기고, 화면이 스스로 다시 붙는다.
- **데이터는 PVC에 남는다.** 백엔드를 다시 올려도 DB 데이터는 유지된다. 지우려면 `kubectl -n coursefit delete pvc data-postgres-0` 후 다시 올린다.
- **CORS는 아직 로컬용이다.** `app/main.py`의 허용 주소가 `http://localhost:3000`으로 박혀 있다. 프런트를 다른 주소에 올리면 그 주소를 환경 변수로 받도록 고쳐야 브라우저 요청이 막히지 않는다. (별도 작업)
- **마이그레이션 도구는 없다.** 테이블을 바꾸면 PVC를 지우고 다시 올리거나 직접 `ALTER TABLE` 한다.
- **파드의 통신은 필요한 곳만 열려 있다** (`70-network-policy.yaml`). 파드를 새로 더하거나 다른 곳과 통신하게 되면 여기에도 열어야 한다. 안 열면 연결이 시간 초과로 실패한다.
- **메모리.** 쿠버네티스 자체가 램을 먹으므로 오라클 Arm 무료 서버라면 4GB 이상으로 잡는 편이 좋다.

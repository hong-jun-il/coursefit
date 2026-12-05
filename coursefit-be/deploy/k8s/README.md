# 쿠버네티스로 백엔드 올리기

백엔드(FastAPI), PostgreSQL, Redis를 쿠버네티스에 올린다. 단일 노드(k3s)나 로컬(kind) 기준이다.
운영이 아니라 **공부·연습용**이다. 지금 `docker-compose.yml`로도 똑같이 돌아간다.

## 파일

| 파일                      | 무엇                                          |
| ------------------------- | --------------------------------------------- |
| `../../Dockerfile`        | 백엔드 이미지 (coursefit-be 폴더에 있다)      |
| `00-namespace.yaml`       | 네임스페이스 `coursefit`                      |
| `20-secret.example.yaml`  | DB·Redis 계정과 접속 주소 (복사해서 비밀번호를 바꾼다) |
| `30-postgres.yaml`        | PostgreSQL StatefulSet + PVC + Service        |
| `35-redis.yaml`           | Redis Deployment + Service (디스크에 쓰지 않는다) |
| `40-backend.yaml`         | 백엔드 Deployment + Service (DB 대기 포함)    |
| `50-ingress.yaml`         | 바깥 요청을 백엔드로 (k3s Traefik)            |

`compose`와의 대응: `db` → `30-postgres`, `redis` → `35-redis`, `be` → `40-backend`, `environment` → Secret, 외부 포트 → Ingress.

## 1. 이미지 빌드

```bash
cd coursefit-be
docker build -t coursefit-be:local .
```

## 2. 이미지를 클러스터가 보게 하기

이미지를 레지스트리에 올리지 않으면, 클러스터 안으로 직접 넣어 줘야 한다.

- **k3s**: `docker save coursefit-be:local | sudo k3s ctr images import -`
- **kind**(로컬 연습): `kind load docker-image coursefit-be:local`

레지스트리(GHCR 등)를 쓰면 이 단계 대신 `40-backend.yaml`의 `image`를 그 주소로 바꾸고 `imagePullPolicy: Always`로 둔다.

## 3. 비밀번호 넣기

```bash
cp deploy/k8s/20-secret.example.yaml deploy/k8s/20-secret.yaml
# 20-secret.yaml 을 열어 비밀번호 두 곳(POSTGRES_PASSWORD, DATABASE_URL)을 같은 값으로 바꾼다.
# Redis 비밀번호 두 곳(REDIS_PASSWORD, REDIS_URL)도 같은 값으로 바꾼다.
# 이 파일은 .gitignore에 있어 깃에 올라가지 않는다.
```

## 4. 올리기

```bash
kubectl apply -f deploy/k8s/00-namespace.yaml
kubectl apply -f deploy/k8s/20-secret.yaml
kubectl apply -f deploy/k8s/30-postgres.yaml
kubectl apply -f deploy/k8s/35-redis.yaml
kubectl apply -f deploy/k8s/40-backend.yaml
kubectl apply -f deploy/k8s/50-ingress.yaml   # 도메인이 있을 때만
```

확인:

```bash
kubectl -n coursefit get pods          # postgres-0, redis-..., backend-... 모두 Running
kubectl -n coursefit logs deploy/backend
```

## 5. 열어 보기

- **도메인이 있으면**: `50-ingress.yaml`의 host를 그 도메인으로 바꾸고, DNS를 노드 IP로 맞춘다. `https://<도메인>/health`.
- **도메인이 없으면**(로컬 연습): 포트 포워딩으로 바로 본다.
  ```bash
  kubectl -n coursefit port-forward svc/backend 8000:8000
  curl localhost:8000/health
  ```

## 알아 둘 것

- **시작할 때 테이블을 만든다.** 백엔드가 뜨면서 없는 테이블을 만든다(`app/main.py`). 학생 행은 학생이 로그인할 때 생긴다.
- **`replicas`는 1로 둔다.** 정해진 시각에 도는 비교과 수집과 테이블 만들기가 여러 파드에서 겹치는 것을 따로 확인하지 않았다.
- **로그인은 종정시 계정으로만 된다.** `40-backend.yaml`에 `JONGJEONGSI_LOGIN=on`이 들어 있다. 빼면 아무도 로그인할 수 없다.
- **종정시 세션은 Redis에 있다.** 종정시로 로그인한 학생의 이름·과목·성적은 Redis 메모리에만 있고 디스크에 쓰지 않는다. 백엔드를 다시 올려도 로그인이 유지되지만, Redis 파드가 다시 뜨면 모두 풀린다. 전에 만든 Secret에 `REDIS_PASSWORD`, `REDIS_URL`이 없으면 백엔드와 Redis 파드가 뜨지 않으니 Secret부터 다시 넣는다.
- **데이터는 PVC에 남는다.** 백엔드를 다시 올려도 DB 데이터는 유지된다. 지우려면 `kubectl -n coursefit delete pvc data-postgres-0` 후 다시 올린다.
- **CORS는 아직 로컬용이다.** `app/main.py`의 허용 주소가 `http://localhost:3000`으로 박혀 있다. 프런트를 다른 주소에 올리면 그 주소를 환경 변수로 받도록 고쳐야 브라우저 요청이 막히지 않는다. (별도 작업)
- **마이그레이션 도구는 없다.** 테이블을 바꾸면 PVC를 지우고 다시 올리거나 직접 `ALTER TABLE` 한다.
- **메모리.** 쿠버네티스 자체가 램을 먹으므로 오라클 Arm 무료 서버라면 4GB 이상으로 잡는 편이 좋다.

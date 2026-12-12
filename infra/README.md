# 인프라 (Terraform)

쿠버네티스 바깥, 즉 OCI의 설정을 코드로 관리한다. 쿠버네티스 안쪽은 [`coursefit-be/deploy`](../coursefit-be/deploy)를 ArgoCD가 관리한다.

| 폴더 | 무엇 | 누가 적용하나 |
|---|---|---|
| `terraform` | 서버 앞의 방화벽(보안 목록) | GitHub Actions (`.github/workflows/terraform.yml`) |
| `bootstrap` | 상태 파일 버킷, 커뮤니티 사진 버킷, 운영 비밀 금고(Vault), GitHub Actions용·사진용 OCI 계정과 권한, 서버가 금고를 읽는 권한 | 사람이 처음 한 번 |

## 바꾸는 법

`terraform`을 고쳐 PR을 올리면 무엇이 바뀌는지 댓글이 달린다. `main`에 머지하면 적용된다.
지우거나 다시 만드는 변경은 자동으로 하지 않고 멈춘다.

## 처음 한 번 준비하기

```bash
oci session authenticate --region ap-singapore-2 --profile-name coursefit
(umask 077 && openssl genrsa -out ~/.oci/coursefit-terraform.pem 2048)
openssl rsa -in ~/.oci/coursefit-terraform.pem -pubout -out ~/.oci/coursefit-terraform.pub.pem
terraform -chdir=infra/bootstrap init -backend-config=../terraform/backend.hcl
terraform -chdir=infra/bootstrap apply
infra/bootstrap/set-secrets.sh
```

`bootstrap`의 상태 파일도 `coursefit-tfstate` 버킷의 `bootstrap.tfstate`에 둔다. 버킷이 아직 없는 새 계정이라면 `bootstrap/main.tf`의 `backend "oci"` 블록을 잠시 빼고 적용한다. 그다음 `set-secrets.sh`로 `backend.hcl`을 만들고 블록을 되돌린 뒤 `init -migrate-state -backend-config=../terraform/backend.hcl`로 옮긴다.

`terraform.tfvars`, `backend.hcl`, 상태 파일에는 계정 정보가 들어 있어 깃에 올리지 않는다.

## 내 컴퓨터에서 미리보기

```bash
terraform -chdir=infra/terraform init -backend-config=backend.hcl
terraform -chdir=infra/terraform plan
```

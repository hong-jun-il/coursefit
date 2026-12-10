#!/usr/bin/env bash
# 적용한 값을 GitHub Secrets에 넣고, 이 컴퓨터에서 쓸 infra/terraform/backend.hcl을 만든다.
# 개인키와 OCID는 화면에 찍지 않는다.
set -euo pipefail
cd "$(dirname "$0")"

repo=hong-jun-il/coursefit
key=~/.oci/coursefit-terraform.pem
namespace=$(terraform output -raw namespace)
user=$(terraform output -raw user_id)
fingerprint=$(terraform output -raw fingerprint)
tenancy=$(sed -nE 's/^tenancy_id *= *"(.*)"/\1/p' terraform.tfvars)
[ -s "$key" ] && [ -s ../terraform/terraform.tfvars ] && [ -n "$tenancy" ]

# 워크플로가 이 설정을 러너의 ~/.oci/config로 저장한다
gh secret set OCI_CONFIG --repo "$repo" <<EOF
[coursefit]
user=$user
fingerprint=$fingerprint
tenancy=$tenancy
region=ap-singapore-2
key_file=/home/runner/.oci/coursefit-terraform.pem
EOF
gh secret set OCI_PRIVATE_KEY --repo "$repo" < "$key"
gh secret set TF_VARS --repo "$repo" < ../terraform/terraform.tfvars
gh secret set TF_BACKEND_NAMESPACE --repo "$repo" --body "$namespace"

cat > ../terraform/backend.hcl <<EOF
namespace = "$namespace"
auth      = "SecurityToken"
EOF
echo "GitHub Secrets 4개와 infra/terraform/backend.hcl을 만들었어요"

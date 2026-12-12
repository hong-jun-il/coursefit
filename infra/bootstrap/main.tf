# Terraform을 GitHub Actions에서 돌리기 위한 준비. 처음 한 번 사람이 적용한다 (infra/README.md).
# 상태를 둘 곳과 CI 계정은 자동화가 돌기 전에 있어야 해서 infra/terraform과 나눈다.
terraform {
  required_version = ">= 1.16"
  required_providers {
    oci = {
      source  = "oracle/oci"
      version = "~> 9.16"
    }
  }

  # 상태 파일은 아래에서 만드는 tfstate 버킷에 둔다. 버킷이 생기기 전 첫 적용은 로컬 상태로 하고,
  # 그 뒤 init -migrate-state로 옮긴다. namespace와 auth는 init할 때 준다 (infra/README.md).
  backend "oci" {
    bucket              = "coursefit-tfstate"
    key                 = "bootstrap.tfstate"
    region              = "ap-singapore-2"
    config_file_profile = "coursefit"
  }
}

provider "oci" {
  auth                = "SecurityToken"
  config_file_profile = "coursefit"
  region              = "ap-singapore-2"
}

variable "tenancy_id" {
  type        = string
  description = "테넌시(루트 컴파트먼트)의 OCID. terraform.tfvars에 둔다"
}

variable "public_key_path" {
  type        = string
  default     = "~/.oci/coursefit-terraform.pub.pem"
  description = "CI 계정에 등록할 공개키. 개인키는 Terraform에 넣지 않는다"
}

# 기본값을 두지 않아 apply할 때 물어본다 (공개 저장소라 이메일을 적지 않는다).
variable "ci_user_email" {
  type        = string
  description = "CI 계정의 이메일. OCI가 유저마다 요구한다"
}

variable "photos_user_email" {
  type        = string
  description = "커뮤니티 사진을 읽고 쓰는 계정의 이메일. CI 계정과 다른 주소여야 할 수 있다"
}

# 기본값을 두지 않는다 (공개 저장소라 OCID를 적지 않는다). terraform.tfvars에 둔다.
variable "server_instance_id" {
  type        = string
  description = "k3s가 도는 A1 서버의 인스턴스 OCID. 이 서버만 운영 비밀을 읽을 수 있다"

  validation {
    condition     = startswith(var.server_instance_id, "ocid1.instance.")
    error_message = "인스턴스 OCID(ocid1.instance.로 시작)를 terraform.tfvars에 적는다."
  }
}

data "oci_objectstorage_namespace" "this" {
  compartment_id = var.tenancy_id
}

# infra/terraform의 상태 파일을 두는 비공개 버킷. 잘못 덮어써도 되돌릴 수 있게 이전 버전을 남긴다.
resource "oci_objectstorage_bucket" "tfstate" {
  compartment_id = var.tenancy_id
  namespace      = data.oci_objectstorage_namespace.this.namespace
  name           = "coursefit-tfstate"
  access_type    = "NoPublicAccess"
  versioning     = "Enabled"

  lifecycle {
    prevent_destroy = true
  }
}

# GitHub Actions가 쓰는 계정. 비밀번호를 만들지 않고 API 키만 둔다.
resource "oci_identity_user" "terraform" {
  compartment_id = var.tenancy_id
  name           = "coursefit-terraform"
  description    = "GitHub Actions runs Terraform for coursefit"
  email          = var.ci_user_email
}

resource "oci_identity_group" "terraform" {
  compartment_id = var.tenancy_id
  name           = "coursefit-terraform"
  description    = "Terraform permissions for coursefit CI"
}

resource "oci_identity_user_group_membership" "terraform" {
  user_id  = oci_identity_user.terraform.id
  group_id = oci_identity_group.terraform.id
}

resource "oci_identity_api_key" "terraform" {
  user_id   = oci_identity_user.terraform.id
  key_value = file(pathexpand(var.public_key_path))
}

# 방화벽 규칙을 고치고 상태 파일을 읽고 쓰는 것만 허용한다. 서버와 다른 버킷은 만질 수 없다.
resource "oci_identity_policy" "terraform" {
  compartment_id = var.tenancy_id
  name           = "coursefit-terraform"
  description    = "Terraform permissions for coursefit CI"
  statements = [
    "Allow group ${oci_identity_group.terraform.name} to manage security-lists in tenancy",
    "Allow group ${oci_identity_group.terraform.name} to read vcns in tenancy",
    "Allow group ${oci_identity_group.terraform.name} to read buckets in tenancy where target.bucket.name = '${oci_objectstorage_bucket.tfstate.name}'",
    "Allow group ${oci_identity_group.terraform.name} to manage objects in tenancy where target.bucket.name = '${oci_objectstorage_bucket.tfstate.name}'",
  ]
}

# 커뮤니티 사진을 두는 비공개 버킷. 사진은 백엔드가 읽어서 보여준다.
resource "oci_objectstorage_bucket" "photos" {
  compartment_id = var.tenancy_id
  namespace      = data.oci_objectstorage_namespace.this.namespace
  name           = "coursefit-photos"
  access_type    = "NoPublicAccess"

  lifecycle {
    prevent_destroy = true
  }
}

# 백엔드가 쓰는 계정. 접속 키(Customer Secret Key)는 상태 파일에 남지 않게 OCI 콘솔에서 사람이 발급한다.
resource "oci_identity_user" "photos" {
  compartment_id = var.tenancy_id
  name           = "coursefit-photos"
  description    = "Backend reads and writes community photos"
  email          = var.photos_user_email
}

resource "oci_identity_group" "photos" {
  compartment_id = var.tenancy_id
  name           = "coursefit-photos"
  description    = "Community photo storage for coursefit backend"
}

resource "oci_identity_user_group_membership" "photos" {
  user_id  = oci_identity_user.photos.id
  group_id = oci_identity_group.photos.id
}

# 사진 버킷 하나만 쓸 수 있다.
resource "oci_identity_policy" "photos" {
  compartment_id = var.tenancy_id
  name           = "coursefit-photos"
  description    = "Community photo storage for coursefit backend"
  statements = [
    "Allow group ${oci_identity_group.photos.name} to read buckets in tenancy where target.bucket.name = '${oci_objectstorage_bucket.photos.name}'",
    "Allow group ${oci_identity_group.photos.name} to manage objects in tenancy where target.bucket.name = '${oci_objectstorage_bucket.photos.name}'",
  ]
}

# 운영 서버가 쓰는 비밀(DB·Redis 비밀번호, Sentry, 사진 키, Grafana)을 모아 두는 금고.
# 비밀 값은 여기서 만들지 않는다. 값이 상태 파일에 남지 않게 OCI 콘솔에서 사람이 넣는다.
# 클러스터의 External Secrets가 이 금고를 읽어 쿠버네티스 Secret을 만든다 (coursefit-be/deploy/secrets).
resource "oci_kms_vault" "secrets" {
  compartment_id = var.tenancy_id
  display_name   = "coursefit-secrets"
  vault_type     = "DEFAULT" # 무료. VIRTUAL_PRIVATE는 전용 하드웨어라 돈이 든다

  lifecycle {
    prevent_destroy = true
  }
}

# 금고 안의 비밀을 암호화하는 키. 소프트웨어 키라 무료다.
resource "oci_kms_key" "secrets" {
  compartment_id      = var.tenancy_id
  display_name        = "coursefit-secrets"
  management_endpoint = oci_kms_vault.secrets.management_endpoint
  protection_mode     = "SOFTWARE"

  key_shape {
    algorithm = "AES"
    length    = 32
  }

  lifecycle {
    prevent_destroy = true
  }
}

# A1 서버 자체를 신원으로 인정한다. 서버 안의 External Secrets가 키 없이 금고에 접속한다.
resource "oci_identity_dynamic_group" "server" {
  compartment_id = var.tenancy_id
  name           = "coursefit-server"
  description    = "k3s server that reads coursefit secrets"
  matching_rule  = "instance.id = '${var.server_instance_id}'"
}

# 서버는 이 금고의 비밀을 읽기만 한다. 비밀을 만들거나 바꾸거나 다른 금고를 볼 수 없다.
resource "oci_identity_policy" "server" {
  compartment_id = var.tenancy_id
  name           = "coursefit-server"
  description    = "k3s server reads coursefit secrets"
  statements = [
    "Allow dynamic-group ${oci_identity_dynamic_group.server.name} to read secret-family in tenancy where target.vault.id = '${oci_kms_vault.secrets.id}'",
  ]
}

output "namespace" {
  value = data.oci_objectstorage_namespace.this.namespace
}

output "user_id" {
  value = oci_identity_user.terraform.id
}

output "fingerprint" {
  value = oci_identity_api_key.terraform.fingerprint
}

# External Secrets의 저장소 설정(ClusterSecretStore)에 넣는다. 깃에는 올리지 않는다.
output "vault_id" {
  value = oci_kms_vault.secrets.id
}

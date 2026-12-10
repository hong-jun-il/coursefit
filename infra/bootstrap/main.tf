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

output "namespace" {
  value = data.oci_objectstorage_namespace.this.namespace
}

output "user_id" {
  value = oci_identity_user.terraform.id
}

output "fingerprint" {
  value = oci_identity_api_key.terraform.fingerprint
}

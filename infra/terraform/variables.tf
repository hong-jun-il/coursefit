# 값은 terraform.tfvars에 둔다 (깃에 올리지 않는다).
variable "compartment_id" {
  type        = string
  description = "네트워크가 있는 컴파트먼트의 OCID"
}

variable "vcn_id" {
  type        = string
  description = "a1-vcn의 OCID"
}

variable "security_list_id" {
  type        = string
  description = "가져올 기본 보안 목록의 OCID"
}

variable "oci_auth" {
  type        = string
  default     = "SecurityToken"
  description = "OCI 로그인 방식. 내 컴퓨터는 SecurityToken(임시 로그인), GitHub Actions는 ApiKey"
}

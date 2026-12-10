terraform {
  required_version = ">= 1.16"
  required_providers {
    oci = {
      source  = "oracle/oci"
      version = "~> 9.16"
    }
  }

  # 상태 파일은 OCI Object Storage에 둔다. 계정마다 다른 값은 init할 때 준다 (infra/README.md).
  backend "oci" {
    bucket              = "coursefit-tfstate"
    key                 = "infra.tfstate"
    region              = "ap-singapore-2"
    config_file_profile = "coursefit"
  }
}

provider "oci" {
  auth                = var.oci_auth
  config_file_profile = "coursefit"
  region              = "ap-singapore-2"
}

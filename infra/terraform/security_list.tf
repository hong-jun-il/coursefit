# 콘솔에서 만든 보안 목록을 가져온다. 상태 파일이 없어져도 이 블록으로 다시 가져올 수 있어 남겨 둔다.
import {
  to = oci_core_security_list.a1
  id = var.security_list_id
}

# 서버(A1) 앞의 방화벽. 여기 없는 규칙은 apply할 때 지워진다. 22번을 빼면 SSH로 들어갈 수 없다.
resource "oci_core_security_list" "a1" {
  compartment_id = var.compartment_id
  vcn_id         = var.vcn_id
  display_name   = "Default Security List for a1-vcn"

  # SSH
  ingress_security_rules {
    protocol = "6" # TCP
    source   = "0.0.0.0/0"
    tcp_options {
      min = 22
      max = 22
    }
  }

  # 웹. 80은 https로 돌려보내기와 인증서 발급에만 쓴다 (coursefit-be/deploy/k8s/45-traefik.yaml).
  ingress_security_rules {
    description = "HTTP"
    protocol    = "6"
    source      = "0.0.0.0/0"
    tcp_options {
      min = 80
      max = 80
    }
  }
  ingress_security_rules {
    description = "HTTPS"
    protocol    = "6"
    source      = "0.0.0.0/0"
    tcp_options {
      min = 443
      max = 443
    }
  }
  # ICMP: 길이 막혔거나 패킷이 너무 크다는 알림 (OCI가 기본으로 넣은 규칙)
  ingress_security_rules {
    protocol = "1" # ICMP
    source   = "0.0.0.0/0"
    icmp_options {
      type = 3
      code = 4
    }
  }
  ingress_security_rules {
    protocol = "1" # ICMP
    source   = "10.0.0.0/16"
    icmp_options {
      type = 3
    }
  }

  # 서버에서 바깥으로 나가는 것은 모두 허용한다
  egress_security_rules {
    protocol    = "all"
    destination = "0.0.0.0/0"
  }

  lifecycle {
    prevent_destroy = true
  }
}

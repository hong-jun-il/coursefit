# terraform show -json의 결과를 계정 정보(OCID, 이메일) 없이 요약한다. 공개 저장소의 로그와 댓글에 올리는 용도다.
def port: if .tcp_options[0] then "TCP \(.tcp_options[0].min)~\(.tcp_options[0].max)" else "프로토콜 \(.protocol)" end;
def rules: [.ingress_security_rules[]? | "\(port) ← \(.source)"];
[.resource_changes[] | select(.change.actions != ["no-op"] or .change.importing)] as $c
| if ($c | length) == 0 then "바뀌는 것이 없어요."
  else $c[]
    | "- `\(.address)`: \(.change.actions | join(", "))\(if .change.importing then " (가져오기)" else "" end)",
      (if .type == "oci_core_security_list" and .change.after then
        ((.change.before // {}) | rules) as $b | (.change.after | rules) as $a
        | (($a - $b)[] | "  - 열기: \(.)"), (($b - $a)[] | "  - 닫기: \(.)")
      else empty end)
  end

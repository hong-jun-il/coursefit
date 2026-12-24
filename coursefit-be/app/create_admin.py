"""관리자 계정을 만들고, 비밀번호를 정하는 링크를 보여준다. 맨 처음의 전체 관리자를 만들 때 쓴다.

    uv run python -m app.create_admin 이메일                                  # 전체 관리자
    uv run python -m app.create_admin 이메일 --role college --college IT공과대학
    uv run python -m app.create_admin 이메일 --base https://앱주소             # 링크의 앞부분

이미 있는 계정이면 새 링크만 만든다 (비밀번호를 잊었을 때). 링크는 7일 동안 한 번만 쓸 수 있다.
운영에서는 백엔드 파드 안에서 돌린다: kubectl -n coursefit exec deploy/backend -- python -m app.create_admin ...
"""

import argparse

from app import admin
from app.catalog import get_catalog
from app.store import store


def main() -> int:
    parser = argparse.ArgumentParser(description="관리자 계정을 만들고 비밀번호를 정하는 링크를 보여준다.")
    parser.add_argument("email")
    parser.add_argument("--role", choices=list(admin.MENUS), default="all")
    parser.add_argument("--college")
    parser.add_argument("--base", default="http://localhost:3000", help="앱 주소 (기본: 내 컴퓨터)")
    args = parser.parse_args()
    colleges = {u["college"] for u in get_catalog().units.values()}
    if (args.role == "college") != (args.college in colleges):
        parser.error(f"단과대 관리자에게는 --college를 이 가운데서 골라 적는다: {', '.join(sorted(colleges))}")
    store.init()
    email = admin.clean_email(args.email)
    known = next((a for a in admin.accounts() if a["email"] == email), None)
    if known:
        role, college, token = known["role"], known["college"], admin.renew_link(known["id"])
    else:
        role, college = args.role, args.college
        _, token = admin.invite(email, role, college)
    print(f"{admin.name_of(role, college)} ({email})")
    print(f"{args.base.rstrip('/')}/admin/join#{token}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

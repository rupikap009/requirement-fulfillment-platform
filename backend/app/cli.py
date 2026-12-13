import argparse

from sqlalchemy import select

from app.db import SessionLocal
from app.models import User


def provision_admin(email: str) -> bool:
    normalized_email = email.strip().lower()
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == normalized_email))
        if user is None:
            print(f"No registered account found for {normalized_email}.")
            return False
        if user.is_admin:
            print(f"{normalized_email} is already an administrator.")
            return True
        user.is_admin = True
        db.commit()
        print(f"Administrator access granted to {normalized_email}.")
        return True


def main() -> None:
    parser = argparse.ArgumentParser(description="Provision an existing Assemble account as an administrator.")
    subparsers = parser.add_subparsers(dest="command", required=True)
    provision = subparsers.add_parser("provision-admin", help="Grant administrator access to a registered account.")
    provision.add_argument("email", help="Email address of the already registered account")
    args = parser.parse_args()

    if args.command == "provision-admin" and not provision_admin(args.email):
        raise SystemExit(1)


if __name__ == "__main__":
    main()

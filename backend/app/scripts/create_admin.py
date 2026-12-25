"""Safe CLI provisioning script for the single administrator account (FR-ADMIN-009).

Usage:
    python -m app.scripts.create_admin --username owner --email owner@example.com
Password is read securely via prompt (getpass) or ADMIN_PASSWORD env var — never hard-coded.
"""

import argparse
import getpass
import os
import sys

from sqlalchemy import select

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.entities import Admin


def main() -> int:
    parser = argparse.ArgumentParser(description="Create or update the admin account.")
    parser.add_argument("--username", required=True, help="Admin username")
    parser.add_argument("--email", required=True, help="Admin email address")
    parser.add_argument(
        "--update-password",
        action="store_true",
        help="Update the password if the admin already exists.",
    )
    parser.add_argument(
        "--must-change-credentials",
        action="store_true",
        help="Require the admin to update their password on next login.",
    )
    args = parser.parse_args()

    password = os.environ.get("ADMIN_PASSWORD")
    if not password:
        password = getpass.getpass("Enter admin password (min 10 chars): ")
        confirm = getpass.getpass("Confirm admin password: ")
        if password != confirm:
            print("Error: passwords do not match.", file=sys.stderr)
            return 1

    if len(password) < 10:
        print("Error: password must be at least 10 characters long.", file=sys.stderr)
        return 1

    with SessionLocal() as db:
        existing = db.scalar(
            select(Admin).where(
                (Admin.username == args.username.strip())
                | (Admin.email == args.email.strip().lower())
            )
        )
        if existing:
            if not args.update_password:
                print(
                    f"Admin '{existing.username}' already exists. "
                    "Pass --update-password to rotate the password.",
                    file=sys.stderr,
                )
                return 1
            existing.password_hash = hash_password(password)
            existing.is_active = True
            existing.must_change_credentials = bool(args.must_change_credentials)
            db.commit()
            print(f"Updated password for admin '{existing.username}'.")
            return 0

        admin_count = db.query(Admin).count()
        if admin_count > 0:
            print(
                "Error: this release supports a single administrator account. "
                "Use --update-password on the existing account.",
                file=sys.stderr,
            )
            return 1

        admin = Admin(
            username=args.username.strip(),
            email=args.email.strip().lower(),
            password_hash=hash_password(password),
            is_active=True,
            must_change_credentials=bool(args.must_change_credentials),
        )
        db.add(admin)
        db.commit()
        print(f"Created admin account '{admin.username}' ({admin.email}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

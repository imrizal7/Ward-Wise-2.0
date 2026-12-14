"""Safe QA & Test Data Cleanup Script for WardWise 2.0.

Provides controlled, non-destructive cleanup of automated test and QA artifacts
while preserving genuine citizen registrations, production notices, and core seed personas.

Safety features:
- Defaults to DRY-RUN mode (requires --confirm-cleanup to apply any changes).
- Environment guard: Refuses to run against production databases unless --allow-production-cleanup is passed.
- Automatic timestamped backup (wardwise.db.backup_<timestamp>) created prior to any mutations.
- Specific pattern matching for test fixtures rather than blindly deleting non-seed accounts.
- Complete referential integrity verification (PRAGMA foreign_key_check).
- Detailed inventory output showing exact counts of preserved vs. removable records.
"""

import argparse
import datetime
import os
import re
import shutil
import sqlite3
import sys
from typing import Dict, List, Set, Tuple

CORE_PERSONA_IDS = (
    "user-superadmin",
    "user-ward-official",
    "user-ramesh",
    "user-anjali",
)

# Test-generated patterns from automated test runners
TEST_USERNAME_PATTERNS = [
    r"^test_.*",
    r"^p11_.*",
    r"^p12_.*",
    r"^p2_.*",
    r"^hs_.*",
    r"^gn_.*",
    r"^user_[0-9a-f]{8,}$",
    r"^rem_u.*",
    r"^store_u.*",
    r"^auth_u.*",
    r"^creator_.*",
    r"^official_.*",
    r"^citizen_.*",
    r"^pytest_.*",
]

TEST_EMAIL_DOMAINS = ["@example.com", "@test.com"]


def is_test_user(user_id: str, username: str, email: str) -> bool:
    """Determine if a user is an automated test artifact."""
    if user_id in CORE_PERSONA_IDS:
        return False

    username_lower = (username or "").lower()
    email_lower = (email or "").lower()

    for pattern in TEST_USERNAME_PATTERNS:
        if re.match(pattern, username_lower):
            return True

    for domain in TEST_EMAIL_DOMAINS:
        if email_lower.endswith(domain):
            return True

    return False


def create_backup(db_path: str) -> str:
    """Create a timestamped backup of the database."""
    timestamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d_%H%M%S")
    backup_path = f"{db_path}.backup_{timestamp}"
    shutil.copy2(db_path, backup_path)
    return backup_path


def run_cleanup(
    db_path: str = "wardwise.db",
    dry_run: bool = True,
    allow_production: bool = False,
) -> Dict[str, any]:
    if not os.path.exists(db_path):
        print(f"Error: Database file '{db_path}' not found.")
        sys.exit(1)

    # Production safety guard
    env = os.environ.get("ENVIRONMENT", "development").lower()
    if env == "production" and not allow_production:
        print("ERROR: Refusing to run cleanup against production environment.")
        print("Provide --allow-production-cleanup to override this guard.")
        sys.exit(1)

    conn = sqlite3.connect(db_path)
    cur = conn.cursor()

    # 1. Analyze Users
    cur.execute("SELECT id, username, email, role, is_verified FROM users")
    all_users = cur.fetchall()

    test_user_ids: List[str] = []
    preserved_users: List[Tuple] = []

    for row in all_users:
        u_id, u_name, u_email, u_role, u_ver = row
        if is_test_user(u_id, u_name, u_email):
            test_user_ids.append(u_id)
        else:
            preserved_users.append(row)

    # 2. Analyze Grievances
    cur.execute("SELECT id, title, owner_id FROM grievances")
    all_grievances = cur.fetchall()
    test_grievance_ids: List[str] = []
    preserved_grievances: List[Tuple] = []

    for g_id, g_title, g_owner in all_grievances:
        if g_owner in test_user_ids or (g_title and g_title.startswith("Test Grievance")):
            test_grievance_ids.append(g_id)
        else:
            preserved_grievances.append((g_id, g_title, g_owner))

    # 3. Analyze Posts
    cur.execute("SELECT id, media_headline, author_id FROM posts")
    all_posts = cur.fetchall()
    test_post_ids: List[str] = []
    preserved_posts: List[Tuple] = []

    for p_id, p_headline, p_author in all_posts:
        if p_author in test_user_ids or (p_headline and p_headline.startswith("Test Post")):
            test_post_ids.append(p_id)
        else:
            preserved_posts.append((p_id, p_headline, p_author))

    # 4. Analyze Notices
    cur.execute("SELECT id, title_nepali, title_english, published_by_user_id FROM government_notices")
    all_notices = cur.fetchall()
    test_notice_ids: List[str] = []
    preserved_notices: List[Tuple] = []

    for n_id, n_nep, n_eng, n_pub in all_notices:
        title_eng = n_eng or ""
        if n_pub in test_user_ids or title_eng.startswith("Test Notice") or title_eng.startswith("Published Notice ") or title_eng.startswith("Draft Notice "):
            test_notice_ids.append(n_id)
        else:
            preserved_notices.append((n_id, n_nep, n_eng, n_pub))

    # Inventory Report
    print("=" * 60)
    print("WARDWISE 2.0 — QA DATA CLEANUP INVENTORY")
    print("=" * 60)
    print(f"Database Target: {os.path.abspath(db_path)}")
    print(f"Execution Mode:  {'DRY-RUN (Simulated)' if dry_run else 'LIVE EXECUTION'}")
    print("-" * 60)
    print(f"Users:        Total {len(all_users):4d} | To Delete {len(test_user_ids):4d} | Preserved {len(preserved_users):4d}")
    print(f"Grievances:   Total {len(all_grievances):4d} | To Delete {len(test_grievance_ids):4d} | Preserved {len(preserved_grievances):4d}")
    print(f"Posts:        Total {len(all_posts):4d} | To Delete {len(test_post_ids):4d} | Preserved {len(preserved_posts):4d}")
    print(f"Notices:      Total {len(all_notices):4d} | To Delete {len(test_notice_ids):4d} | Preserved {len(preserved_notices):4d}")
    print("-" * 60)

    print("Preserved User Accounts:")
    for u in preserved_users:
        print(f"  [✓] {u[1]} ({u[2]}) - Role: {u[3]}, Verified: {bool(u[4])}")

    if dry_run:
        print("\n" + "=" * 60)
        print("DRY-RUN COMPLETED: No records were modified or deleted.")
        print("To execute live cleanup, re-run with: --confirm-cleanup")
        print("=" * 60)
        conn.close()
        return {
            "dry_run": True,
            "test_users": len(test_user_ids),
            "preserved_users": len(preserved_users),
            "test_grievances": len(test_grievance_ids),
            "preserved_grievances": len(preserved_grievances),
            "test_posts": len(test_post_ids),
            "preserved_posts": len(preserved_posts),
        }

    # Live cleanup with automated backup
    print("\nCreating timestamped backup before execution...")
    backup_file = create_backup(db_path)
    print(f"Backup created: {backup_file}")

    cur.execute("PRAGMA foreign_keys = OFF;")

    # Purge test grievances
    if test_grievance_ids:
        q_g = ",".join(["?"] * len(test_grievance_ids))
        cur.execute(f"DELETE FROM grievance_events WHERE grievance_id IN ({q_g})", test_grievance_ids)
        cur.execute(f"DELETE FROM grievances WHERE id IN ({q_g})", test_grievance_ids)

    # Purge test notices
    if test_notice_ids:
        q_n = ",".join(["?"] * len(test_notice_ids))
        cur.execute(f"DELETE FROM notice_review_events WHERE notice_id IN ({q_n})", test_notice_ids)
        cur.execute(f"DELETE FROM government_notices WHERE id IN ({q_n})", test_notice_ids)

    # Purge test user-dependent records
    if test_user_ids:
        q_u = ",".join(["?"] * len(test_user_ids))
        cur.execute(f"DELETE FROM comments WHERE author_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM saved_posts WHERE user_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM reactions WHERE user_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM event_rsvps WHERE user_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM events WHERE organizer_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM community_memberships WHERE user_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM community_moderation_logs WHERE actor_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM community_reports WHERE reporter_id IN ({q_u}) OR resolved_by_id IN ({q_u})", test_user_ids * 2)
        cur.execute(f"DELETE FROM communities WHERE creator_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM notifications WHERE actor_id IN ({q_u}) OR recipient_id IN ({q_u})", test_user_ids * 2)
        cur.execute(f"DELETE FROM notification_preferences WHERE user_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM ai_usage_records WHERE user_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM stored_files WHERE owner_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM refresh_tokens WHERE user_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM password_reset_tokens WHERE user_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM email_verification_otps WHERE user_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM posts WHERE author_id IN ({q_u})", test_user_ids)
        cur.execute(f"DELETE FROM users WHERE id IN ({q_u})", test_user_ids)

    # Ensure core seed personas remain verified
    core_placeholders = ",".join(["?"] * len(CORE_PERSONA_IDS))
    cur.execute(
        f"UPDATE users SET is_verified = 1 WHERE id IN ({core_placeholders})",
        CORE_PERSONA_IDS,
    )

    conn.commit()

    # Integrity verification
    cur.execute("PRAGMA foreign_keys = ON;")
    cur.execute("PRAGMA foreign_key_check;")
    fk_errors = cur.fetchall()

    if fk_errors:
        print(f"WARNING: Foreign key violations detected: {fk_errors}")
    else:
        print("Referential integrity check passed: 0 foreign key violations.")

    conn.close()
    print("=" * 60)
    print("CLEANUP SUCCESSFUL")
    print("=" * 60)

    return {
        "dry_run": False,
        "backup": backup_file,
        "purged_users": len(test_user_ids),
        "preserved_users": len(preserved_users),
    }


def main():
    parser = argparse.ArgumentParser(description="Safely clean QA and test data in WardWise 2.0")
    parser.add_argument("--db-path", default="wardwise.db", help="Path to SQLite database")
    parser.add_argument(
        "--confirm-cleanup",
        action="store_true",
        help="Execute live cleanup. If not provided, script defaults to dry-run.",
    )
    parser.add_argument(
        "--allow-production-cleanup",
        action="store_true",
        help="Allow running cleanup even if ENVIRONMENT=production.",
    )

    args = parser.parse_args()
    dry_run = not args.confirm_cleanup

    run_cleanup(
        db_path=args.db_path,
        dry_run=dry_run,
        allow_production=args.allow_production_cleanup,
    )


if __name__ == "__main__":
    main()

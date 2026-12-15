"""Purge ALL demo and test data from wardwise.db while preserving real user accounts."""

import sqlite3
import os
import shutil
import datetime
import sys

DB_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "wardwise.db"))

def create_backup(db_path: str) -> str:
    timestamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d_%H%M%S")
    backup_path = f"{db_path}.backup_{timestamp}"
    shutil.copy2(db_path, backup_path)
    return backup_path

def purge():
    print("PROHIBITED: purge_demo_data.py has been permanently disabled in compliance with WARDWISE ABSOLUTE AUDIT RULES:")
    print("Rule 1: DO NOT run the previous database purge again.")
    print("Rule 2: DO NOT reset, truncate, recreate, or overwrite any database.")
    print("Operation aborted. No changes made.")
    return
    if not os.path.exists(DB_PATH):
        print(f"Error: Database {DB_PATH} not found.")
        return

    backup_file = create_backup(DB_PATH)
    print(f"Created safety backup at: {backup_file}")

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()

    c.execute("PRAGMA foreign_keys = OFF;")

    print("Purging demo and test data from wardwise.db...")

    # 1. Purge posts, comments, reactions, saved posts
    c.execute("DELETE FROM comments")
    c.execute("DELETE FROM reactions")
    c.execute("DELETE FROM saved_posts")
    c.execute("DELETE FROM posts")
    print("Purged all posts, comments, reactions, saved_posts.")

    # 2. Purge grievances and grievance events
    c.execute("DELETE FROM grievance_events")
    c.execute("DELETE FROM grievances")
    c.execute("DELETE FROM hello_sarkar_grievances")
    print("Purged all grievances and grievance events.")

    # 3. Purge notifications
    c.execute("DELETE FROM notifications")
    print("Purged all notifications.")

    # 4. Purge notices and related tables
    c.execute("DELETE FROM notice_audit_events")
    c.execute("DELETE FROM notice_documents")
    c.execute("DELETE FROM notice_publication_records")
    c.execute("DELETE FROM notice_review_decisions")
    c.execute("DELETE FROM extraction_results")
    c.execute("DELETE FROM job_records")
    c.execute("DELETE FROM notice_drafts")
    c.execute("DELETE FROM government_notices")
    print("Purged all notices, drafts, and extraction records.")

    # 5. Purge test events & RSVPs
    c.execute("DELETE FROM event_rsvps")
    c.execute("DELETE FROM events")

    # 6. Purge test and demo user accounts (Ramesh, Anjali, Bikash, Nirmala, Sita, test accounts)
    c.execute("""
        DELETE FROM users 
        WHERE username IN ('ramesh_adhikari', 'anjali_tamang', 'bikash_shrestha', 'nirmala_poudel', 'sita_gurung')
           OR id IN ('user-ramesh', 'user-anjali', 'user-bikash', 'user-nirmala', 'user-sita')
           OR username LIKE 'p11_%'
           OR username LIKE 'p2_%'
           OR username LIKE 'p12_%'
           OR username LIKE 'test_%'
           OR email LIKE '%@example.com'
           OR email LIKE '%@test.com'
           OR email = 'kavita.shrestha@example.org'
    """)
    print("Purged all demo personas (Ramesh, Anjali, Bikash, Nirmala, Sita) and test accounts.")

    # 7. Clean up orphaned communities, memberships, tokens, OTPs, preferences
    c.execute("DELETE FROM community_moderation_logs WHERE actor_id NOT IN (SELECT id FROM users)")
    c.execute("DELETE FROM community_reports WHERE reporter_id NOT IN (SELECT id FROM users) OR (resolved_by_id IS NOT NULL AND resolved_by_id NOT IN (SELECT id FROM users))")
    c.execute("DELETE FROM community_memberships WHERE user_id NOT IN (SELECT id FROM users)")
    c.execute("DELETE FROM communities WHERE creator_id NOT IN (SELECT id FROM users)")
    c.execute("DELETE FROM refresh_tokens WHERE user_id NOT IN (SELECT id FROM users)")
    c.execute("DELETE FROM password_reset_tokens WHERE user_id NOT IN (SELECT id FROM users)")
    c.execute("DELETE FROM email_verification_otps WHERE user_id NOT IN (SELECT id FROM users)")
    c.execute("DELETE FROM notification_preferences WHERE user_id NOT IN (SELECT id FROM users)")
    c.execute("DELETE FROM ai_usage_records WHERE user_id NOT IN (SELECT id FROM users)")
    c.execute("DELETE FROM stored_files WHERE owner_id NOT IN (SELECT id FROM users)")
    print("Cleaned up orphaned records from communities, memberships, tokens, OTPs, preferences.")

    conn.commit()

    # 8. Referential Integrity check
    c.execute("PRAGMA foreign_keys = ON;")
    c.execute("PRAGMA foreign_key_check;")
    fk_violations = c.fetchall()

    if fk_violations:
        print(f"ERROR: Foreign key violations remain: {fk_violations}")
        conn.close()
        raise RuntimeError("Foreign key violations after purge!")
    else:
        print("PRAGMA foreign_key_check PASSED: 0 violations.")

    print("\n=== PRESERVED ACTIVE USERS ===")
    for row in c.execute("SELECT id, email, username, role, is_active, is_verified FROM users").fetchall():
        print(row)

    print("\n=== TABLE COUNTS ===")
    tables = [row[0] for row in c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").fetchall()]
    for t in tables:
        cnt = c.execute(f"SELECT count(*) FROM {t}").fetchone()[0]
        if cnt > 0:
            print(f"{t}: {cnt}")

    conn.close()
    print("\nDatabase cleanup complete!")

if __name__ == "__main__":
    purge()

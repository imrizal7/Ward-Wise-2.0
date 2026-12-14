import sqlite3

def clean_database():
    conn = sqlite3.connect('wardwise.db')
    cur = conn.cursor()
    cur.execute("PRAGMA foreign_keys = OFF;")

    core_ids = ('user-superadmin', 'user-ward-official', 'user-ramesh', 'user-anjali')
    placeholders = ','.join(['?'] * len(core_ids))

    # Test user IDs
    cur.execute(f"SELECT id FROM users WHERE id NOT IN ({placeholders})", core_ids)
    test_user_ids = [r[0] for r in cur.fetchall()]
    print(f"Purging {len(test_user_ids)} test users...")

    # Test grievance IDs
    cur.execute(f"SELECT id FROM grievances WHERE owner_id NOT IN ({placeholders})", core_ids)
    test_grievance_ids = [r[0] for r in cur.fetchall()]
    print(f"Purging {len(test_grievance_ids)} test grievances...")

    if test_grievance_ids:
        q_g = ','.join(['?'] * len(test_grievance_ids))
        cur.execute(f"DELETE FROM grievance_events WHERE grievance_id IN ({q_g})", test_grievance_ids)
        cur.execute(f"DELETE FROM grievances WHERE id IN ({q_g})", test_grievance_ids)

    if test_user_ids:
        q_u = ','.join(['?'] * len(test_user_ids))
        # Purge all dependent tables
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

    # Grandfather all core users to is_verified=1
    cur.execute("UPDATE users SET is_verified = 1 WHERE id IN ('user-superadmin', 'user-ward-official', 'user-ramesh', 'user-anjali')")

    conn.commit()
    cur.execute("PRAGMA foreign_keys = ON;")
    cur.execute("PRAGMA foreign_key_check;")
    fk_errors = cur.fetchall()
    if fk_errors:
        print("FK Check Failed:", fk_errors)
    else:
        print("FK Check Passed: Clean referential integrity!")

    cur.execute("SELECT id, email, username, role, is_verified FROM users")
    print("\nActive Core Seed Accounts:")
    for row in cur.fetchall():
        print(f"  {row[1]} ({row[3]}) - verified: {bool(row[4])}")

    cur.execute("SELECT count(*) FROM grievances")
    print(f"\nRemaining Seed Grievances: {cur.fetchone()[0]}")

    cur.execute("SELECT count(*) FROM posts")
    print(f"Remaining Seed Posts: {cur.fetchone()[0]}")

    cur.execute("SELECT count(*) FROM government_notices")
    print(f"Remaining Government Notices: {cur.fetchone()[0]}")

    conn.close()

if __name__ == "__main__":
    clean_database()

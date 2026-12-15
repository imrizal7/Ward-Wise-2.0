"""Verification of Future Account Preservation on an Isolated Test Database.

Ensures:
1. Synthetic future registered citizens (UUIDv4, custom names/domains) are PRESERVED by default.
2. No fixed 3-account whitelist is used.
3. No classification based solely on name, email domain, or account count.
4. Active database 'wardwise.db' is completely untouched.
"""

import datetime
import os
import shutil
import sqlite3
import uuid
from backend.scripts.clean_qa_data import is_test_user, run_cleanup

TEST_DB_PATH = "test_future_citizen_cleanup.db"


def setup_isolated_db():
    if os.path.exists(TEST_DB_PATH):
        os.remove(TEST_DB_PATH)

    # Copy actual schema and existing clean data to isolated test database
    shutil.copy2("wardwise.db", TEST_DB_PATH)

    conn = sqlite3.connect(TEST_DB_PATH)
    cur = conn.cursor()
    now_ts = datetime.datetime.now(datetime.timezone.utc).isoformat()

    # 1. Synthetic FUTURE Citizen 1 (registered via standard registration flow)
    future_citizen_1_id = str(uuid.uuid4())
    cur.execute(
        """INSERT INTO users (id, email, username, hashed_password, full_name, role, ward_number, municipality, is_active, is_verified, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)""",
        (future_citizen_1_id, "pramod.kavre@gmail.com", "pramod_nepal_2027", "hash4", "Pramod Nepal", "CITIZEN", 4, "Dhulikhel", now_ts, now_ts),
    )

    # 2. Synthetic FUTURE Citizen 2 (registered with custom domain)
    future_citizen_2_id = str(uuid.uuid4())
    cur.execute(
        """INSERT INTO users (id, email, username, hashed_password, full_name, role, ward_number, municipality, is_active, is_verified, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)""",
        (future_citizen_2_id, "anita.g@yahoo.com", "anita_gurung", "hash5", "Anita Gurung", "CITIZEN", 2, "Dhulikhel", now_ts, now_ts),
    )

    # 3. Transient Pytest Test Runner artifact
    pytest_runner_id = str(uuid.uuid4())
    cur.execute(
        """INSERT INTO users (id, email, username, hashed_password, full_name, role, is_active, is_verified, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?)""",
        (pytest_runner_id, "pytest_runner@test.local", "pytest_transient_account", "hash6", "Pytest Transient", "CITIZEN", now_ts, now_ts),
    )

    # 4. Legacy demo persona seed
    cur.execute(
        """INSERT INTO users (id, email, username, hashed_password, full_name, role, is_active, is_verified, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?)""",
        ("user-ramesh", "ramesh@example.com", "ramesh_adhikari", "hash7", "Ramesh Adhikari", "CITIZEN", now_ts, now_ts),
    )

    conn.commit()
    conn.close()
    return future_citizen_1_id, future_citizen_2_id


def test_future_citizen_preservation():
    """Verify that future registered citizens are preserved during cleanup."""
    cit1_id, cit2_id = setup_isolated_db()

    # Step A: Test classification logic directly
    assert is_test_user(cit1_id, "pramod_nepal_2027", "pramod.kavre@gmail.com") is False
    assert is_test_user(cit2_id, "anita_gurung", "anita.g@yahoo.com") is False
    assert is_test_user("user-superadmin", "superadmin", "admin@wardwise.gov.np") is False
    assert is_test_user("user-ward-official", "ward4_official", "ward4@dhulikhel.gov.np") is False
    assert is_test_user("906ef919-d8aa-4e7c-80c6-9631a5972b2c", "sudarshan", "rijalsudarshan7@gmail.com") is False

    # Transient runner should be flagged
    assert is_test_user(str(uuid.uuid4()), "pytest_transient_account", "pytest_runner@test.local") is True
    # Legacy seed should be flagged
    assert is_test_user("user-ramesh", "ramesh_adhikari", "ramesh@example.com") is True

    # Record active DB mtime to guarantee it is untouched
    active_db_mtime = os.path.getmtime("wardwise.db")

    # Step B: Run cleanup in DRY RUN mode on the isolated test database
    dry_summary = run_cleanup(db_path=TEST_DB_PATH, dry_run=True, allow_production=False)
    assert dry_summary["test_users"] == 2  # pytest runner + user-ramesh
    assert dry_summary["preserved_users"] == 5    # 3 existing legitimate + 2 future citizens

    # Step C: Run actual cleanup on the isolated test database
    live_summary = run_cleanup(db_path=TEST_DB_PATH, dry_run=False, allow_production=False)
    assert live_summary["purged_users"] == 2
    assert live_summary["preserved_users"] == 5

    # Step D: Verify isolated DB state after cleanup
    conn = sqlite3.connect(TEST_DB_PATH)
    cur = conn.cursor()
    remaining_users = {row[0]: (row[1], row[2], row[3]) for row in cur.execute("SELECT id, email, username, role FROM users").fetchall()}
    conn.close()

    assert len(remaining_users) == 5
    # Future citizen 1 is PRESERVED
    assert cit1_id in remaining_users
    assert remaining_users[cit1_id][0] == "pramod.kavre@gmail.com"
    # Future citizen 2 is PRESERVED
    assert cit2_id in remaining_users
    assert remaining_users[cit2_id][0] == "anita.g@yahoo.com"
    # Existing 3 accounts are PRESERVED
    assert "user-superadmin" in remaining_users
    assert "user-ward-official" in remaining_users
    assert "906ef919-d8aa-4e7c-80c6-9631a5972b2c" in remaining_users

    # Verify active DB was completely untouched
    assert os.path.getmtime("wardwise.db") == active_db_mtime

    # Clean up isolated test db
    if os.path.exists(TEST_DB_PATH):
        os.remove(TEST_DB_PATH)
    # Also clean up any auto-backup of the test db
    for f in os.listdir("."):
        if f.startswith(f"{TEST_DB_PATH}.backup_"):
            os.remove(f)

    print("Future Citizen Preservation Test: PASSED (100% PRESERVED)")

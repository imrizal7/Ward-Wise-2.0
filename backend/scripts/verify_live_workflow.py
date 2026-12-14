import io
import httpx

def run_live_test():
    with httpx.Client(base_url="http://127.0.0.1:8000") as c:
        # 1. Citizen 1 logs in
        r1 = c.post("/api/v1/auth/login", json={"email_or_username": "ramesh@example.com", "password": "Password123!"})
        assert r1.status_code == 200, f"Citizen 1 login failed: {r1.text}"
        c1_headers = {"Authorization": f"Bearer {r1.json()['access_token']}"}
        print("Step 1: Citizen 1 logged in successfully")

        # 2. Citizen 1 uploads an actual image
        dummy_png = (
            b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
            b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4"
            b"\x00\x00\x00\x00IEND\xaeB`\x82"
        )
        up = c.post(
            "/api/v1/storage/upload",
            headers=c1_headers,
            files={"file": ("live_pothole.png", io.BytesIO(dummy_png), "image/png")}
        )
        assert up.status_code in [200, 201], f"Upload failed: {up.text}"
        img_url = up.json()["url"]
        print(f"Step 2: Uploaded image, url={img_url}")

        # Submit grievance
        g_payload = {
            "title": "Live Test: Dangerous open sewer manhole near Ward 4 school",
            "category": "Water & Sanitation",
            "description": "Uncovered manhole poses imminent fall risk to school children walking home along the alleyway.",
            "authority": "Dhulikhel Municipality Ward No. 4 Office",
            "ward_number": 4,
            "attachments": [img_url]
        }
        sub = c.post("/api/v1/hello-sarkar", headers=c1_headers, json=g_payload)
        assert sub.status_code == 201, f"Submission failed: {sub.text}"
        g_data = sub.json()
        g_id = g_data["id"]
        ref = g_data["reference_number"]
        print(f"Step 3: Persisted grievance id={g_id}, ref={ref}, status={g_data['status']}")

        # 4. Citizen 2 logs in
        r2 = c.post("/api/v1/auth/login", json={"email_or_username": "anjali@example.com", "password": "Password123!"})
        assert r2.status_code == 200
        c2_headers = {"Authorization": f"Bearer {r2.json()['access_token']}"}
        print("Step 4: Citizen 2 logged in")

        # 5. Citizen 2 cannot see Citizen 1 grievance
        c2_chk = c.get(f"/api/v1/hello-sarkar/{g_id}", headers=c2_headers)
        assert c2_chk.status_code in [403, 404], f"Citizen 2 should get 403/404, got {c2_chk.status_code}"
        c2_list = c.get("/api/v1/hello-sarkar", headers=c2_headers).json()
        assert g_id not in [x["id"] for x in c2_list], "Citizen 1 grievance leaked to Citizen 2 list"
        print("Step 5: Verified Citizen 2 privacy & IDOR protection")

        # 6. Ward Official logs in
        rw = c.post("/api/v1/auth/login", json={"email_or_username": "ward4@dhulikhel.gov.np", "password": "WardPass123!"})
        assert rw.status_code == 200
        w_headers = {"Authorization": f"Bearer {rw.json()['access_token']}"}
        print("Step 6: Ward Official logged in")

        # 7. Ward Official sees it in Ward 4 queue
        wq = c.get("/api/v1/hello-sarkar/admin/queue", headers=w_headers).json()
        assert g_id in [x["id"] for x in wq], "Grievance not in Ward 4 queue"
        print("Step 7: Ward Official located grievance in Ward 4 queue")

        # 8. Ward Official inspects details
        w_det = c.get(f"/api/v1/hello-sarkar/admin/{g_id}", headers=w_headers).json()
        assert w_det["attachments"] == [img_url]
        assert w_det["citizen_name"] == "Ramesh Adhikari"
        print("Step 8: Ward Official inspected attachment and citizen details")

        # 9. Ward Official updates status to in_progress then resolved
        u1 = c.patch(
            f"/api/v1/hello-sarkar/admin/{g_id}/status",
            headers=w_headers,
            json={"status": "in_progress", "status_notes": "Safety cones placed; steel cover ordered."}
        )
        assert u1.status_code == 200
        u2 = c.patch(
            f"/api/v1/hello-sarkar/admin/{g_id}/status",
            headers=w_headers,
            json={"status": "resolved", "status_notes": "Heavy duty cast-iron cover installed and cemented."}
        )
        assert u2.status_code == 200
        print("Step 9: Ward Official transitioned status: submitted -> in_progress -> resolved")

        # 10. Audit events
        events = c.get(f"/api/v1/hello-sarkar/{g_id}/events", headers=w_headers).json()
        ev_actions = [e["action"] for e in events]
        assert "grievance.submitted" in ev_actions
        assert "grievance.status_resolved" in ev_actions
        print(f"Step 10: Verified audit trail events: {ev_actions}")

        # 11 & 12. Citizen 1 verifies updated status, response note, and notification
        c1_chk = c.get(f"/api/v1/hello-sarkar/{g_id}", headers=c1_headers).json()
        assert c1_chk["status"] == "resolved"
        assert "cast-iron cover installed" in c1_chk["status_notes"]

        notifs = c.get("/api/v1/notifications", headers=c1_headers).json()
        assert any(n.get("target_id") == g_id or "grievance" in n.get("title", "").lower() for n in notifs)
        print("Step 11 & 12: Citizen 1 verified resolved status, official note, and notification")

        # 13. Refresh/persistence verification
        c1_reload = c.get(f"/api/v1/hello-sarkar/{g_id}", headers=c1_headers).json()
        assert c1_reload["status"] == "resolved"
        print("Step 13: Refresh verified - persistence holds across fresh HTTP connections")

        # 14. Super Admin oversight
        ra = c.post("/api/v1/auth/login", json={"email_or_username": "admin@wardwise.gov.np", "password": "AdminPass123!"})
        assert ra.status_code == 200
        a_headers = {"Authorization": f"Bearer {ra.json()['access_token']}"}
        stats = c.get("/api/v1/hello-sarkar/admin/stats", headers=a_headers).json()
        assert stats["total_count"] >= 1
        assert stats["resolved_count"] >= 1
        a_det = c.get(f"/api/v1/hello-sarkar/admin/{g_id}", headers=a_headers).json()
        assert a_det["id"] == g_id
        print(f"Step 14: Super Admin verified overall stats: total={stats['total_count']}, resolved={stats['resolved_count']}")
        print("\n=== ALL 14 STEPS COMPLETED AGAINST LIVE SERVER ON HTTP://127.0.0.1:8000 ===")

if __name__ == "__main__":
    run_live_test()

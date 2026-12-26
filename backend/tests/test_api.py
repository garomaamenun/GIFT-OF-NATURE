"""End-to-end backend tests mapped to SRS Section 16 and AT-001..AT-009."""

from io import BytesIO

import pytest

from app.core.exceptions import AppError
from app.services.validators import extract_youtube_video_id

API = "/api/v1"


def test_health_check(client):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_youtube_url_validation():
    assert extract_youtube_video_id("https://www.youtube.com/watch?v=dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_youtube_video_id("https://youtu.be/dQw4w9WgXcQ?t=42") == "dQw4w9WgXcQ"
    assert extract_youtube_video_id("https://www.youtube.com/embed/dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_youtube_video_id("dQw4w9WgXcQ") == "dQw4w9WgXcQ"

    for bad in [
        '<iframe src="https://youtube.com/embed/dQw4w9WgXcQ"></iframe>',
        "https://vimeo.com/123456789",
        "https://evil.example.com/watch?v=dQw4w9WgXcQ",
        "https://youtube.com/watch?v=short",
        "not a url",
    ]:
        with pytest.raises(AppError):
            extract_youtube_video_id(bad)


def test_at001_admin_login_logout_and_csrf(client, admin_creds):
    # Invalid password rejected
    bad = client.post(
        f"{API}/auth/login",
        json={"username_or_email": admin_creds["username"], "password": "wrong"},
    )
    assert bad.status_code == 401

    # Unauthenticated admin route rejected
    assert client.get(f"{API}/dashboard/stats").status_code == 401
    assert client.post(f"{API}/categories", json={"name": "Nope"}).status_code == 401

    # Valid login sets HttpOnly access cookie + CSRF cookie
    ok = client.post(
        f"{API}/auth/login",
        json={
            "username_or_email": admin_creds["email"],
            "password": admin_creds["password"],
        },
    )
    assert ok.status_code == 200
    assert ok.json()["data"]["admin"]["username"] == admin_creds["username"]

    # State-changing request via cookies WITHOUT X-CSRF-Token is blocked
    no_csrf = client.post(f"{API}/categories", json={"name": "Blocked"})
    assert no_csrf.status_code == 403

    # With CSRF header it succeeds
    csrf = client.cookies.get("csrf_token")
    allowed = client.post(
        f"{API}/categories",
        json={"name": "Math"},
        headers={"X-CSRF-Token": csrf},
    )
    assert allowed.status_code == 201

    # Logout revokes session token
    out = client.post(f"{API}/auth/logout", headers={"X-CSRF-Token": csrf})
    assert out.status_code == 200
    assert client.get(f"{API}/auth/me").status_code == 401


def test_category_integrity_and_reassignment(auth_client):
    cat1 = auth_client.post(f"{API}/categories", json={"name": "Computer Science"}).json()["data"]
    cat2 = auth_client.post(f"{API}/categories", json={"name": "Engineering"}).json()["data"]

    # Duplicate slug rejected with 409
    dup = auth_client.post(f"{API}/categories", json={"name": "Computer Science"})
    assert dup.status_code == 409

    # Attach a course to cat1
    course = auth_client.post(
        f"{API}/courses",
        json={"title": "Intro to Python", "category_id": cat1["id"], "status": "draft"},
    ).json()["data"]

    # Cannot delete cat1 while referenced
    blocked = auth_client.delete(f"{API}/categories/{cat1['id']}")
    assert blocked.status_code == 409

    # Reassigning to cat2 allows clean deletion
    deleted = auth_client.delete(
        f"{API}/categories/{cat1['id']}", params={"reassign_to_id": cat2["id"]}
    )
    assert deleted.status_code == 204
    updated = auth_client.get(f"{API}/courses/admin/{course['id']}").json()["data"]
    assert updated["category_id"] == cat2["id"]


def test_category_deletion_unassign_and_validation(auth_client):
    cat = auth_client.post(f"{API}/categories", json={"name": "Temporary Subject"}).json()["data"]
    course = auth_client.post(
        f"{API}/courses",
        json={"title": "Course In Temp Cat", "category_id": cat["id"], "status": "draft"},
    ).json()["data"]

    # Rejects conflicting query parameters
    conflict_params = auth_client.delete(
        f"{API}/categories/{cat['id']}",
        params={"reassign_to_id": cat["id"], "unassign": True},
    )
    assert conflict_params.status_code == 400

    # Without unassign or reassign_to_id, referenced category returns 409
    blocked = auth_client.delete(f"{API}/categories/{cat['id']}")
    assert blocked.status_code == 409

    # With unassign=true, dependent course becomes uncategorized and category is deleted
    deleted = auth_client.delete(f"{API}/categories/{cat['id']}", params={"unassign": True})
    assert deleted.status_code == 204

    updated = auth_client.get(f"{API}/courses/admin/{course['id']}").json()["data"]
    assert updated["category_id"] is None
    assert updated["category"] is None


def test_at002_to_at008_full_publishing_and_draft_privacy(auth_client, fake_storage):
    # Create draft course (AT-002)
    course = auth_client.post(
        f"{API}/courses",
        json={
            "title": "Data Structures",
            "description": "Core CS structures.",
            "difficulty": "beginner",
            "status": "draft",
            "is_featured": True,
        },
    ).json()["data"]

    # Draft course is invisible publicly (AT-008)
    assert auth_client.get(f"{API}/courses/{course['slug']}").status_code == 404
    assert auth_client.get(f"{API}/courses").json()["data"] == []

    # Publish course
    pub_course = auth_client.put(
        f"{API}/courses/{course['id']}", json={"status": "published"}
    ).json()["data"]
    assert pub_course["status"] == "published"
    assert auth_client.get(f"{API}/courses/{course['slug']}").status_code == 200

    # Create 2 chapters & reorder (AT-003)
    ch1 = auth_client.post(
        f"{API}/courses/{course['id']}/chapters",
        json={"title": "Arrays & Lists", "status": "published"},
    ).json()["data"]
    ch2 = auth_client.post(
        f"{API}/courses/{course['id']}/chapters",
        json={"title": "Trees & Graphs", "status": "draft"},
    ).json()["data"]

    # Public course shows only published ch1
    public_view = auth_client.get(f"{API}/courses/{course['slug']}").json()["data"]
    assert [c["id"] for c in public_view["chapters"]] == [ch1["id"]]

    # Publish ch2 and reorder so ch2 comes first
    auth_client.put(f"{API}/chapters/{ch2['id']}", json={"status": "published"})
    reordered = auth_client.put(
        f"{API}/courses/{course['id']}/chapters/reorder",
        json={"chapter_ids": [ch2["id"], ch1["id"]]},
    ).json()["data"]
    assert [c["id"] for c in reordered] == [ch2["id"], ch1["id"]]

    # Create video lessons (AT-004)
    les1 = auth_client.post(
        f"{API}/chapters/{ch2['id']}/lessons",
        json={
            "title": "Binary Trees",
            "youtube_url": "https://youtu.be/dQw4w9WgXcQ",
            "objectives": ["Understand tree nodes", "Traverse in-order"],
            "status": "published",
        },
    ).json()["data"]
    les2 = auth_client.post(
        f"{API}/chapters/{ch1['id']}/lessons",
        json={
            "title": "Dynamic Arrays",
            "youtube_url": "https://www.youtube.com/watch?v=9bZkp7q19f0",
            "status": "draft",
        },
    ).json()["data"]

    # Draft lesson is hidden publicly
    assert auth_client.get(f"{API}/lessons/{les2['slug']}").status_code == 404

    # Publish les2 and check prev/next navigation (AT-005)
    auth_client.put(f"{API}/lessons/{les2['id']}", json={"status": "published"})
    lesson_detail = auth_client.get(f"{API}/lessons/{les1['slug']}").json()["data"]
    assert lesson_detail["youtube_video_id"] == "dQw4w9WgXcQ"
    assert lesson_detail["previous_lesson"] is None
    assert lesson_detail["next_lesson"]["slug"] == les2["slug"]

    # Create a notes-only lesson without a YouTube video
    notes_res = auth_client.post(
        f"{API}/chapters/{ch1['id']}/lessons",
        json={
            "title": "Big-O Cheat Sheet",
            "description": "<h3>Summary</h3><p>Key complexity classes.</p>",
            "status": "published",
        },
    )
    assert notes_res.status_code == 201
    les3 = notes_res.json()["data"]
    assert les3["youtube_video_id"] is None
    assert les3["thumbnail_url"] is None
    les3_detail = auth_client.get(f"{API}/lessons/{les3['slug']}").json()["data"]
    assert les3_detail["youtube_video_id"] is None
    assert "Key complexity classes." in les3_detail["description"]

    # Clearing youtube_url on an existing video lesson converts it to notes-only
    cleared = auth_client.put(f"{API}/lessons/{les2['id']}", json={"youtube_url": ""}).json()["data"]
    assert cleared["youtube_video_id"] is None
    assert cleared["thumbnail_url"] is None

    # PLACEHOLDER: PDF upload/download/delete assertions paused while Cloudflare R2 is disabled.
    # Re-enable `materials` router in app/api/v1/router.py and uncomment below once R2 is configured.
    #
    # # Invalid PDF rejected (AT-006 validation)
    # bad_upload = auth_client.post(
    #     f"{API}/materials/upload",
    #     data={"title": "Fake PDF", "status": "draft"},
    #     files={"file": ("notes.txt", BytesIO(b"hello world"), "text/plain")},
    # )
    # assert bad_upload.status_code == 400
    #
    # fake_sig = auth_client.post(
    #     f"{API}/materials/upload",
    #     data={"title": "Spoofed PDF", "status": "draft"},
    #     files={"file": ("spoof.pdf", BytesIO(b"NOT_A_PDF"), "application/pdf")},
    # )
    # assert fake_sig.status_code == 400
    #
    # # Valid PDF upload succeeds
    # pdf_bytes = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF"
    # uploaded = auth_client.post(
    #     f"{API}/materials/upload",
    #     data={
    #         "title": "Trees Cheat Sheet",
    #         "status": "draft",
    #         "course_id": course["id"],
    #         "lesson_id": les1["id"],
    #     },
    #     files={"file": ("trees-sheet.pdf", BytesIO(pdf_bytes), "application/pdf")},
    # )
    # assert uploaded.status_code == 201
    # mat = uploaded.json()["data"]
    # assert len(fake_storage.objects) == 1
    #
    # # Draft material is hidden publicly (AT-008)
    # assert auth_client.get(f"{API}/materials/{mat['id']}/download").status_code == 404
    #
    # # Publish & download (AT-007)
    # auth_client.put(f"{API}/materials/{mat['id']}", json={"status": "published"})
    # dl = auth_client.get(f"{API}/materials/{mat['id']}/download?mode=attachment")
    # assert dl.status_code == 200
    # assert "fake-r2.local/" in dl.json()["data"]["url"]
    #
    # # Deleting material removes R2 object
    # assert auth_client.delete(f"{API}/materials/{mat['id']}").status_code == 204
    # assert len(fake_storage.objects) == 0
    # assert len(fake_storage.deleted_keys) == 1
    assert auth_client.get(f"{API}/materials").status_code == 404


def test_at009_contact_and_dashboard_stats(auth_client, fake_email, admin_creds):
    # Honeypot submission silently succeeds without storing or emailing
    bot = auth_client.post(
        f"{API}/contact",
        json={
            "sender_name": "SpamBot",
            "sender_email": "bot@spam.example",
            "subject": "Buy stuff",
            "message": "Click here for spam!",
            "website": "http://spam.example",
        },
    )
    assert bot.status_code == 201
    assert len(fake_email.sent) == 0

    # Legitimate submission stored AND emailed to active admin fallback
    valid = auth_client.post(
        f"{API}/contact",
        json={
            "sender_name": "Alice Student",
            "sender_email": "alice@example.com",
            "subject": "Question about Binary Trees",
            "message": "Could you share an extra example for traversal?",
        },
    )
    assert valid.status_code == 201
    assert len(fake_email.sent) == 1
    assert fake_email.sent[0]["to_email"] == admin_creds["email"]
    assert fake_email.sent[0]["sender_email"] == "alice@example.com"
    assert fake_email.sent[0]["subject"] == "Question about Binary Trees"

    inbox = auth_client.get(f"{API}/contact/messages").json()["data"]
    assert len(inbox) == 1
    msg = inbox[0]
    assert msg["is_read"] is False

    # Dashboard counts match database
    stats = auth_client.get(f"{API}/dashboard/stats").json()["data"]
    assert stats["messages_total"] == 1
    assert stats["messages_unread"] == 1

    # Mark read & delete
    patched = auth_client.patch(
        f"{API}/contact/messages/{msg['id']}", json={"is_read": True}
    ).json()["data"]
    assert patched["is_read"] is True
    assert auth_client.delete(f"{API}/contact/messages/{msg['id']}").status_code == 204


def test_contact_email_recipient_priority_and_failure_resilience(
    auth_client, fake_email, monkeypatch
):
    from app.core.config import get_settings

    # Portfolio email takes priority over admin email fallback
    auth_client.put(f"{API}/portfolio", json={"email": "portfolio-owner@example.com"})
    res1 = auth_client.post(
        f"{API}/contact",
        json={
            "sender_name": "Bob",
            "sender_email": "bob@example.com",
            "subject": "Portfolio priority",
            "message": "Checking portfolio email resolution.",
        },
    )
    assert res1.status_code == 201
    assert fake_email.sent[-1]["to_email"] == "portfolio-owner@example.com"

    # CONTACT_NOTIFY_EMAIL env var overrides both portfolio and admin emails
    monkeypatch.setenv("CONTACT_NOTIFY_EMAIL", "alerts@example.com")
    get_settings.cache_clear()
    try:
        res2 = auth_client.post(
            f"{API}/contact",
            json={
                "sender_name": "Carol",
                "sender_email": "carol@example.com",
                "subject": "Env override",
                "message": "Checking CONTACT_NOTIFY_EMAIL override.",
            },
        )
        assert res2.status_code == 201
        assert fake_email.sent[-1]["to_email"] == "alerts@example.com"
    finally:
        monkeypatch.delenv("CONTACT_NOTIFY_EMAIL", raising=False)
        get_settings.cache_clear()

    # SMTP failure must NOT break saving the message in the inbox
    fake_email.should_fail = True
    res3 = auth_client.post(
        f"{API}/contact",
        json={
            "sender_name": "Dave",
            "sender_email": "dave@example.com",
            "subject": "SMTP outage test",
            "message": "Should still be saved in the inbox.",
        },
    )
    assert res3.status_code == 201
    subjects = [m["subject"] for m in auth_client.get(f"{API}/contact/messages").json()["data"]]
    assert "SMTP outage test" in subjects


def test_portfolio_public_field_filtering(auth_client):
    auth_client.put(
        f"{API}/portfolio",
        json={
            "full_name": "Dr. Jane Educator",
            "headline": "Computer Science Instructor",
            "email": "jane@example.com",
            "location": "San Francisco, CA",
            "skills": ["Python", "Systems"],
            "public_fields": {"email": False, "location": True, "skills": True},
        },
    )
    pub = auth_client.get(f"{API}/portfolio").json()["data"]
    assert pub["full_name"] == "Dr. Jane Educator"
    assert pub["email"] is None  # hidden by public_fields
    assert pub["location"] == "San Francisco, CA"
    assert pub["skills"] == ["Python", "Systems"]

    adm = auth_client.get(f"{API}/portfolio/admin").json()["data"]
    assert adm["email"] == "jane@example.com"  # visible to admin


def test_public_course_search_matches_name_only(auth_client):
    auth_client.post(
        f"{API}/courses",
        json={
            "title": "Linear Algebra Basics",
            "slug": "matrices-course",
            "description": "Deep dive into quantum mechanics concepts.",
            "status": "published",
        },
    )
    auth_client.post(
        f"{API}/courses",
        json={
            "title": "Python 100% Fundamentals",
            "slug": "python-fundamentals",
            "description": "Learn scripting from scratch.",
            "status": "published",
        },
    )

    # Matches course title (case-insensitive substring)
    by_name = auth_client.get(f"{API}/courses", params={"search": "algebra"}).json()["data"]
    assert [c["title"] for c in by_name] == ["Linear Algebra Basics"]

    # Does NOT match description or slug
    assert auth_client.get(f"{API}/courses", params={"search": "quantum"}).json()["data"] == []
    assert auth_client.get(f"{API}/courses", params={"search": "matrices"}).json()["data"] == []

    # Literal percent wildcard is escaped
    by_percent = auth_client.get(f"{API}/courses", params={"search": "100%"}).json()["data"]
    assert [c["title"] for c in by_percent] == ["Python 100% Fundamentals"]


def test_portfolio_social_links_restricted_and_validated(auth_client, db_session):
    from app.models.entities import Portfolio

    # Reject non-http(s) URL scheme
    bad = auth_client.put(
        f"{API}/portfolio",
        json={"social_links": {"youtube": "javascript:alert(1)"}},
    )
    assert bad.status_code == 422

    # Save allowed links plus legacy unsupported keys (ignored by schema)
    res = auth_client.put(
        f"{API}/portfolio",
        json={
            "social_links": {
                "youtube": "https://youtube.com/@educator",
                "tiktok": "https://tiktok.com/@educator",
                "telegram": "https://t.me/educator",
                "facebook": "https://facebook.com/educator",
                "github": "https://github.com/legacy",
                "linkedin": "https://linkedin.com/in/legacy",
                "twitter": "https://twitter.com/legacy",
            }
        },
    )
    assert res.status_code == 200
    assert res.json()["data"]["social_links"] == {
        "youtube": "https://youtube.com/@educator",
        "tiktok": "https://tiktok.com/@educator",
        "telegram": "https://t.me/educator",
        "facebook": "https://facebook.com/educator",
    }

    # Even if legacy keys exist directly in DB, serializer filters them out
    row = db_session.query(Portfolio).first()
    row.social_links = {
        "youtube": "https://youtube.com/@educator",
        "github": "https://github.com/old",
        "twitter": "https://twitter.com/old",
    }
    db_session.commit()
    pub_links = auth_client.get(f"{API}/portfolio").json()["data"]["social_links"]
    assert pub_links == {"youtube": "https://youtube.com/@educator"}


def test_portfolio_profile_image_upload_serve_and_delete(auth_client):
    # Initially no profile image
    assert auth_client.get(f"{API}/portfolio/image").status_code == 404

    # Invalid file rejected
    bad = auth_client.post(
        f"{API}/portfolio/image",
        files={"file": ("bad.png", BytesIO(b"not-an-image"), "image/png")},
    )
    assert bad.status_code == 400

    # Minimal valid PNG bytes (magic header)
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDRfake"
    uploaded = auth_client.post(
        f"{API}/portfolio/image",
        files={"file": ("avatar.png", BytesIO(png_bytes), "image/png")},
    )
    assert uploaded.status_code == 200
    img_url = uploaded.json()["data"]["profile_image_url"]
    assert img_url and img_url.startswith("/api/v1/portfolio/image?v=")

    # Public portfolio includes profile_image_url and image endpoint serves bytes
    pub = auth_client.get(f"{API}/portfolio").json()["data"]
    assert pub["profile_image_url"] == img_url

    served = auth_client.get(img_url)
    assert served.status_code == 200
    assert served.headers["content-type"] == "image/png"
    assert served.content == png_bytes

    # Remove photo
    removed = auth_client.delete(f"{API}/portfolio/image")
    assert removed.status_code == 200
    assert removed.json()["data"]["profile_image_url"] is None
    assert auth_client.get(f"{API}/portfolio/image").status_code == 404


def test_update_admin_credentials_flow(client, admin_creds, db_session):
    from app.models.entities import Admin

    # Unauthenticated request rejected
    assert (
        client.put(
            f"{API}/auth/credentials",
            json={"current_password": admin_creds["password"], "new_username": "newowner"},
        ).status_code
        == 401
    )

    # Login first
    login_res = client.post(
        f"{API}/auth/login",
        json={
            "username_or_email": admin_creds["username"],
            "password": admin_creds["password"],
        },
    )
    assert login_res.status_code == 200
    assert login_res.json()["data"]["admin"]["must_change_credentials"] is False
    csrf = client.cookies.get("csrf_token")
    old_access = client.cookies.get("access_token")
    old_refresh = client.cookies.get("refresh_token")

    # Missing CSRF rejected
    assert (
        client.put(
            f"{API}/auth/credentials",
            json={"current_password": admin_creds["password"], "new_username": "newowner"},
        ).status_code
        == 403
    )

    # Wrong current password rejected with 400 (does not log out)
    bad_pw = client.put(
        f"{API}/auth/credentials",
        json={"current_password": "wrong-password", "new_username": "newowner"},
        headers={"X-CSRF-Token": csrf},
    )
    assert bad_pw.status_code == 400
    assert bad_pw.json()["error"]["code"] == "INVALID_CURRENT_PASSWORD"

    # No-op update rejected
    noop = client.put(
        f"{API}/auth/credentials",
        json={
            "current_password": admin_creds["password"],
            "new_username": admin_creds["username"],
            "new_email": admin_creds["email"],
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert noop.status_code == 400
    assert noop.json()["error"]["code"] == "NO_CHANGES"

    # Invalid username chars & short password rejected
    assert (
        client.put(
            f"{API}/auth/credentials",
            json={"current_password": admin_creds["password"], "new_username": "bad name!"},
            headers={"X-CSRF-Token": csrf},
        ).status_code
        == 422
    )
    assert (
        client.put(
            f"{API}/auth/credentials",
            json={"current_password": admin_creds["password"], "new_password": "short"},
            headers={"X-CSRF-Token": csrf},
        ).status_code
        == 422
    )

    # Update username, email, and password together
    new_username = "updated_owner"
    new_email = "updated@example.com"
    new_password = "BrandNewStrongPassword!456"
    updated = client.put(
        f"{API}/auth/credentials",
        json={
            "current_password": admin_creds["password"],
            "new_username": new_username,
            "new_email": "Updated@Example.com",
            "new_password": new_password,
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert updated.status_code == 200
    admin_data = updated.json()["data"]["admin"]
    assert admin_data["username"] == new_username
    assert admin_data["email"] == new_email
    assert admin_data["must_change_credentials"] is False

    # Old access token is revoked
    revoked_check = client.get(
        f"{API}/auth/me",
        headers={"Authorization": f"Bearer {old_access}"},
    )
    assert revoked_check.status_code == 401

    # New cookies work seamlessly
    assert client.get(f"{API}/auth/me").json()["data"]["username"] == new_username

    # Logout and verify old credentials fail while new credentials succeed
    new_csrf = client.cookies.get("csrf_token")
    client.post(f"{API}/auth/logout", headers={"X-CSRF-Token": new_csrf})
    assert old_refresh != client.cookies.get("refresh_token")

    assert (
        client.post(
            f"{API}/auth/login",
            json={"username_or_email": admin_creds["username"], "password": admin_creds["password"]},
        ).status_code
        == 401
    )
    relogin = client.post(
        f"{API}/auth/login",
        json={"username_or_email": new_username, "password": new_password},
    )
    assert relogin.status_code == 200

    # Verify must_change_credentials enforcement
    admin_row = db_session.query(Admin).first()
    admin_row.must_change_credentials = True
    db_session.commit()

    assert client.get(f"{API}/auth/me").json()["data"]["must_change_credentials"] is True
    blocked = client.get(f"{API}/dashboard/stats")
    assert blocked.status_code == 403
    assert blocked.json()["error"]["code"] == "CREDENTIALS_CHANGE_REQUIRED"

    csrf_mc = client.cookies.get("csrf_token")
    # Username-only change blocked while password change is required
    must_pw = client.put(
        f"{API}/auth/credentials",
        json={"current_password": new_password, "new_username": "another_name"},
        headers={"X-CSRF-Token": csrf_mc},
    )
    assert must_pw.status_code == 400
    assert must_pw.json()["error"]["code"] == "PASSWORD_CHANGE_REQUIRED"

    # Reusing current password rejected
    same_pw = client.put(
        f"{API}/auth/credentials",
        json={"current_password": new_password, "new_password": new_password},
        headers={"X-CSRF-Token": csrf_mc},
    )
    assert same_pw.status_code == 400
    assert same_pw.json()["error"]["code"] == "PASSWORD_UNCHANGED"

    # Setting a new password clears flag and unlocks dashboard
    final_res = client.put(
        f"{API}/auth/credentials",
        json={
            "current_password": new_password,
            "new_username": "final_owner",
            "new_password": "FinalStrongPassword!789",
        },
        headers={"X-CSRF-Token": csrf_mc},
    )
    assert final_res.status_code == 200
    assert final_res.json()["data"]["admin"]["must_change_credentials"] is False
    assert final_res.json()["data"]["admin"]["username"] == "final_owner"
    assert client.get(f"{API}/dashboard/stats").status_code == 200


def test_new_chapter_public_visibility_and_live_event_broadcast(auth_client):
    import asyncio
    from app.core.events import content_broker

    course = auth_client.post(
        f"{API}/courses",
        json={"title": "Live Course", "description": "Desc", "status": "published"},
    ).json()["data"]
    ch1 = auth_client.post(
        f"{API}/courses/{course['id']}/chapters",
        json={"title": "Chapter 1", "status": "published"},
    ).json()["data"]

    async def _subscribe_and_create():
        entry = content_broker.subscribe()
        _, queue = entry
        try:
            res = auth_client.post(
                f"{API}/courses/{course['id']}/chapters",
                json={"title": "Chapter 2", "status": "published"},
            )
            assert res.status_code == 201
            await asyncio.sleep(0)
            assert not queue.empty()
            msg = queue.get_nowait()
            assert '"course"' in msg
            return res.json()["data"]
        finally:
            content_broker.unsubscribe(entry)

    ch2 = asyncio.run(_subscribe_and_create())

    pub_res = auth_client.get(f"{API}/courses/{course['slug']}")
    assert pub_res.status_code == 200
    assert "no-store" in pub_res.headers.get("Cache-Control", "")
    chapters = pub_res.json()["data"]["chapters"]
    assert [c["id"] for c in chapters] == [ch1["id"], ch2["id"]]


def test_course_cover_photo_upload_get_and_delete(auth_client):
    course = auth_client.post(
        f"{API}/courses",
        json={"title": "Cover Photo Course", "description": "Desc", "status": "published"},
    ).json()["data"]
    assert course["thumbnail_url"] is None

    # 404 before upload
    assert auth_client.get(f"{API}/courses/{course['id']}/thumbnail").status_code == 404

    png_bytes = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc`\x00\x00"
        b"\x00\x02\x00\x01H\xaf\xa4q\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    upload_res = auth_client.post(
        f"{API}/courses/{course['id']}/thumbnail",
        files={"file": ("cover.png", png_bytes, "image/png")},
    )
    assert upload_res.status_code == 200
    uploaded = upload_res.json()["data"]
    assert uploaded["thumbnail_url"] is not None
    assert f"/courses/{course['id']}/thumbnail" in uploaded["thumbnail_url"]

    # Fetch thumbnail bytes
    img_res = auth_client.get(f"{API}/courses/{course['id']}/thumbnail")
    assert img_res.status_code == 200
    assert img_res.headers["content-type"].startswith("image/png")
    assert img_res.content == png_bytes

    # Public course detail & list expose thumbnail_url
    pub_detail = auth_client.get(f"{API}/courses/{course['slug']}").json()["data"]
    assert pub_detail["thumbnail_url"] == uploaded["thumbnail_url"]

    # Delete thumbnail
    del_res = auth_client.delete(f"{API}/courses/{course['id']}/thumbnail")
    assert del_res.status_code == 200
    assert del_res.json()["data"]["thumbnail_url"] is None
    assert auth_client.get(f"{API}/courses/{course['id']}/thumbnail").status_code == 404

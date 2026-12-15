import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.core.security import create_access_token, get_password_hash
from backend.app.models.post import Post, PostSourceType, PostStatus, PostVisibility
from backend.app.models.user import User, UserRole
from backend.app.services.post_service import post_service
from backend.app.services.visibility_resolver import visibility_resolver


@pytest.mark.asyncio
async def test_public_post_visibility(
    client: AsyncClient,
    db_session: AsyncSession,
    citizen_headers: dict,
    another_citizen_headers: dict,
):
    """Citizen A creates a public post. Citizen B and unauthenticated viewer can see it."""
    # 1. Citizen A (Ward 4) creates public post
    create_res = await client.post(
        "/api/v1/posts/",
        headers=citizen_headers,
        json={
            "body": "Public notice for everyone in Nepal",
            "type": "text",
            "visibility": "public",
        },
    )
    assert create_res.status_code == 201
    post_id = create_res.json()["id"]

    # 2. Citizen B (Ward 2) can retrieve it
    b_res = await client.get(f"/api/v1/posts/{post_id}", headers=another_citizen_headers)
    assert b_res.status_code == 200
    assert b_res.json()["body"] == "Public notice for everyone in Nepal"

    # 3. Unauthenticated viewer can also retrieve public post
    anon_res = await client.get(f"/api/v1/posts/{post_id}")
    assert anon_res.status_code == 200


@pytest.mark.asyncio
async def test_ward_restricted_post_visibility(
    client: AsyncClient,
    db_session: AsyncSession,
    citizen_headers: dict,
    another_citizen_headers: dict,
):
    """Citizen A (Ward 4) creates ward-restricted post.
    - Another resident in Ward 4 can view.
    - Citizen B in Ward 2 is denied (403).
    - Unauthenticated viewer is denied (403).
    - Citizen A (author) can always view.
    """
    # 1. Citizen A (Ward 4, Dhulikhel) creates ward-restricted post
    create_res = await client.post(
        "/api/v1/posts/",
        headers=citizen_headers,
        json={
            "body": "Dhulikhel Ward 4 drinking water maintenance update",
            "type": "text",
            "visibility": "ward",
            "ward_number": 4,
            "municipality": "Dhulikhel",
        },
    )
    assert create_res.status_code == 201
    post_id = create_res.json()["id"]

    # 2. Author can view
    author_res = await client.get(f"/api/v1/posts/{post_id}", headers=citizen_headers)
    assert author_res.status_code == 200

    # 3. Citizen B (Ward 2, Lalitpur) tries to access -> 403 Forbidden
    b_res = await client.get(f"/api/v1/posts/{post_id}", headers=another_citizen_headers)
    assert b_res.status_code == 403

    # 4. Unauthenticated user tries to access -> 403 Forbidden
    anon_res = await client.get(f"/api/v1/posts/{post_id}")
    assert anon_res.status_code == 403

    # 5. Create another resident in Ward 4, Dhulikhel -> can access
    ward4_user = User(
        email="neighbor_ward4@wardwise.np",
        username="ward4_neighbor",
        hashed_password=get_password_hash("Password123!"),
        full_name="Ward 4 Neighbor",
        ward_number=4,
        municipality="Dhulikhel",
        role=UserRole.CITIZEN,
        is_active=True,
    )
    db_session.add(ward4_user)
    await db_session.commit()
    await db_session.refresh(ward4_user)

    token = create_access_token(
        subject=ward4_user.id,
        additional_claims={"role": ward4_user.role.value, "username": ward4_user.username},
    )
    ward4_headers = {"Authorization": f"Bearer {token}"}

    neighbor_res = await client.get(f"/api/v1/posts/{post_id}", headers=ward4_headers)
    assert neighbor_res.status_code == 200


@pytest.mark.asyncio
async def test_superadmin_can_view_ward_restricted_post(
    client: AsyncClient,
    db_session: AsyncSession,
    citizen_headers: dict,
):
    """Super Admin has system-wide access to view ward-restricted posts."""
    create_res = await client.post(
        "/api/v1/posts/",
        headers=citizen_headers,
        json={
            "body": "Ward 4 community announcement",
            "type": "text",
            "visibility": "ward",
            "ward_number": 4,
            "municipality": "Dhulikhel",
        },
    )
    assert create_res.status_code == 201
    post_id = create_res.json()["id"]

    # Create super admin
    super_admin = User(
        email="superadmin_view_test@wardwise.np",
        username="superadmin_test",
        hashed_password=get_password_hash("SuperAdmin123!"),
        full_name="System Superadmin",
        role=UserRole.SUPER_ADMIN,
        is_active=True,
    )
    db_session.add(super_admin)
    await db_session.commit()
    await db_session.refresh(super_admin)

    sa_token = create_access_token(
        subject=super_admin.id,
        additional_claims={"role": super_admin.role.value, "username": super_admin.username},
    )
    sa_headers = {"Authorization": f"Bearer {sa_token}"}

    sa_res = await client.get(f"/api/v1/posts/{post_id}", headers=sa_headers)
    assert sa_res.status_code == 200


@pytest.mark.asyncio
async def test_ward_restricted_post_feed_and_comment_protection(
    client: AsyncClient,
    db_session: AsyncSession,
    citizen_headers: dict,
    another_citizen_headers: dict,
):
    """Ward-restricted posts must NOT leak in feed or allow comments from outsiders."""
    # 1. Citizen A (Ward 4) creates ward post
    create_res = await client.post(
        "/api/v1/posts/",
        headers=citizen_headers,
        json={
            "body": "Secret Ward 4 post not for Ward 2",
            "type": "text",
            "visibility": "ward",
            "ward_number": 4,
            "municipality": "Dhulikhel",
        },
    )
    post_id = create_res.json()["id"]

    # 2. Citizen B (Ward 2) feed check -> must NOT contain post_id
    feed_res = await client.get("/api/v1/feed", headers=another_citizen_headers)
    assert feed_res.status_code == 200
    feed_items = feed_res.json()["items"]
    feed_ids = [item["id"] for item in feed_items]
    assert post_id not in feed_ids

    # 3. Citizen B tries to add a comment -> 403 Forbidden
    comment_res = await client.post(
        f"/api/v1/posts/{post_id}/comments",
        headers=another_citizen_headers,
        json={"content": "Outsider comment"},
    )
    assert comment_res.status_code == 403

    # 4. Citizen B tries to read comments -> 403 Forbidden
    read_comments_res = await client.get(
        f"/api/v1/posts/{post_id}/comments",
        headers=another_citizen_headers,
    )
    assert read_comments_res.status_code == 403


@pytest.mark.asyncio
async def test_cannot_tamper_with_another_users_post(
    client: AsyncClient,
    citizen_headers: dict,
    another_citizen_headers: dict,
):
    """Citizen B cannot edit Citizen A's post."""
    create_res = await client.post(
        "/api/v1/posts/",
        headers=citizen_headers,
        json={"body": "Original post by Citizen A", "type": "text"},
    )
    post_id = create_res.json()["id"]

    # Citizen B tries to PATCH Citizen A's post
    patch_res = await client.patch(
        f"/api/v1/posts/{post_id}",
        headers=another_citizen_headers,
        json={"body": "Tampered by Citizen B"},
    )
    assert patch_res.status_code == 403


@pytest.mark.asyncio
async def test_citizen_cannot_create_ward_post_in_another_ward(
    client: AsyncClient,
    citizen_headers: dict,
):
    """Citizen in Ward 4 cannot create post restricted to Ward 8."""
    res = await client.post(
        "/api/v1/posts/",
        headers=citizen_headers,
        json={
            "body": "Illegal cross-ward restriction",
            "type": "text",
            "visibility": "ward",
            "ward_number": 8,
        },
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_community_visibility_restrictions(
    client: AsyncClient,
    db_session: AsyncSession,
    citizen_headers: dict,
    another_citizen_headers: dict,
):
    """Community-restricted posts:
    - Non-member denied (403)
    - Active member allowed (200)
    """
    async def mock_comm_checker(db, source_id: str, viewer, post=None):
        if viewer and viewer.username == "test_citizen":
            return True
        return False

    visibility_resolver.register("community", mock_comm_checker)

    post = await post_service.create_post(
        db=db_session,
        source_type=PostSourceType.COMMUNITY,
        source_id="comm-restricted-1",
        payload={
            "body": "Exclusive community internal discussions",
            "type": "text",
            "visibility": "community",
            "community_id": "comm-restricted-1",
        },
    )

    # Member can view
    member_res = await client.get(f"/api/v1/posts/{post.id}", headers=citizen_headers)
    assert member_res.status_code == 200

    # Non-member denied
    non_member_res = await client.get(f"/api/v1/posts/{post.id}", headers=another_citizen_headers)
    assert non_member_res.status_code == 403

    # Unauthenticated denied
    anon_res = await client.get(f"/api/v1/posts/{post.id}")
    assert anon_res.status_code == 403


@pytest.mark.asyncio
async def test_search_excludes_restricted_posts_for_outsiders(
    client: AsyncClient,
    citizen_headers: dict,
    another_citizen_headers: dict,
):
    """Search does not leak ward-restricted posts to residents of other wards."""
    # Citizen A (Ward 4) creates ward post with distinct search keyword
    create_res = await client.post(
        "/api/v1/posts/",
        headers=citizen_headers,
        json={
            "body": "Topsecretnepalkeyword unique confidential notice",
            "type": "text",
            "visibility": "ward",
            "ward_number": 4,
            "municipality": "Dhulikhel",
        },
    )
    assert create_res.status_code == 201

    # Citizen A searches for the keyword -> found
    a_search = await client.get(
        "/api/v1/search?q=Topsecretnepalkeyword",
        headers=citizen_headers,
    )
    assert a_search.status_code == 200
    a_posts = a_search.json().get("posts", [])
    assert len(a_posts) >= 1

    # Citizen B (Ward 2) searches for the keyword -> NOT found
    b_search = await client.get(
        "/api/v1/search?q=Topsecretnepalkeyword",
        headers=another_citizen_headers,
    )
    assert b_search.status_code == 200
    b_posts = b_search.json().get("posts", [])
    assert len(b_posts) == 0


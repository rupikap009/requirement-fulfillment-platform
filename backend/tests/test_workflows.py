import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import Settings, settings
from app.db import Base, get_db
from app.main import app


class TestWorkflows:
    def test_production_rejects_placeholder_secret(self):
        with pytest.raises(ValidationError):
            Settings(
                app_env="production",
                secret_key="replace-with-a-long-random-secret",
                database_url="postgresql+psycopg://user:password@localhost/assemble",
            )

    def setup_method(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        self.session_factory = sessionmaker(bind=self.engine, autoflush=False, expire_on_commit=False)
        Base.metadata.create_all(bind=self.engine)

        def override_db():
            with self.session_factory() as session:
                yield session

        app.dependency_overrides[get_db] = override_db
        self.client = TestClient(app)

    def teardown_method(self):
        self.client.close()
        app.dependency_overrides.clear()
        Base.metadata.drop_all(bind=self.engine)
        self.engine.dispose()

    def register(self, email: str, name: str):
        client = TestClient(app)
        response = client.post(
            "/api/v1/auth/register",
            json={"full_name": name, "email": email, "password": "Long-enough-pass-123"},
        )
        assert response.status_code == 201, response.text
        return client, response.json()["user"]["id"]

    def make_admin(self, email: str):
        with self.session_factory() as session:
            from app.models import User

            user = session.query(User).filter_by(email=email).one()
            user.is_admin = True
            session.commit()

    def test_registration_never_grants_admin_to_configured_email(self, monkeypatch):
        monkeypatch.setenv("ADMIN_EMAILS", "admin@example.com")
        admin_email_account, _ = self.register("admin@example.com", "Admin Email")
        assert admin_email_account.get("/api/v1/auth/me").json()["is_admin"] is False
        assert admin_email_account.get("/api/v1/admin/businesses").status_code == 403

    def test_production_auth_cookie_supports_cross_origin_frontend(self, monkeypatch):
        monkeypatch.setattr(settings, "app_env", "production")
        response = self.client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Cookie Tester",
                "email": "cookie@example.com",
                "password": "Long-enough-pass-123",
            },
        )
        assert response.status_code == 201
        cookie_header = response.headers["set-cookie"].lower()
        assert "samesite=none" in cookie_header
        assert "secure" in cookie_header
        assert "httponly" in cookie_header
        response = self.client.post("/api/v1/auth/logout")
        assert response.status_code == 204
        assert "assemble_session" in response.headers["set-cookie"]
        assert "samesite=none" in response.headers["set-cookie"].lower()
        assert "secure" in response.headers["set-cookie"].lower()

    def test_owner_editable_plan_and_ai_configuration_error(self):
        organizer, organizer_id = self.register("organizer@example.com", "Event Organizer")
        requirement = organizer.post(
            "/api/v1/requirements",
            json={
                "title": "College technology festival",
                "description": "Two day event for five hundred attendees.",
                "location": {"city": "Hyderabad", "locality": "Abids"},
                "budget": 200000,
                "expected_quantity": 500,
            },
        )
        assert requirement.status_code == 201
        requirement_id = requirement.json()["id"]
        venue_id, catering_id = "venue-component", "catering-component"
        cyclic_plan = organizer.put(
            f"/api/v1/requirements/{requirement_id}/plan",
            json={
                "components": [
                    {
                        "id": venue_id,
                        "title": "Venue",
                        "description": "Confirm the event venue.",
                        "category": "Venue",
                        "dependencies": [catering_id],
                    },
                    {
                        "id": catering_id,
                        "title": "Catering",
                        "description": "Food service for five hundred attendees.",
                        "category": "Catering",
                        "dependencies": [venue_id],
                    },
                ]
            },
        )
        assert cyclic_plan.status_code == 422
        plan = organizer.put(
            f"/api/v1/requirements/{requirement_id}/plan",
            json={
                "components": [
                    {
                        "id": venue_id,
                        "title": "Venue",
                        "description": "Confirm the event venue.",
                        "category": "Venue",
                        "priority": "essential",
                        "source": "user",
                        "dependencies": [],
                    },
                    {
                        "id": catering_id,
                        "title": "Catering",
                        "description": "Food service for five hundred attendees.",
                        "category": "Catering",
                        "quantity": 500,
                        "priority": "essential",
                        "source": "ai",
                        "dependencies": [venue_id],
                    },
                ]
            },
        )
        assert plan.status_code == 200
        assert len(plan.json()) == 2
        assert plan.json()[1]["dependencies"] == [venue_id]
        assert organizer.get(f"/api/v1/requirements/{requirement_id}").json()["creator_id"] == organizer_id
        stranger, _ = self.register("stranger@example.com", "A Stranger")
        assert stranger.get(f"/api/v1/requirements/{requirement_id}").status_code == 403
        assert organizer.post(f"/api/v1/requirements/{requirement_id}/analyze").status_code == 503

    def test_verified_provider_matching_capacity_and_complete_quoted_work(self):
        organizer, _ = self.register("organizer2@example.com", "Event Organizer")
        provider, _ = self.register("provider@example.com", "Catering Owner")
        unlisted_provider, _ = self.register("unlisted@example.com", "New Catering Owner")
        admin, _ = self.register("admin@example.com", "Platform Admin")
        self.make_admin("admin@example.com")
        assert admin.get("/api/v1/auth/me").json()["is_admin"] is True

        business = provider.post(
            "/api/v1/businesses",
            json={
                "business_name": "Real Test Catering",
                "description": "Catering services for local college events and organisations.",
                "categories": ["Catering"],
                "capabilities": ["buffet", "event catering"],
                "documents": [{"name": "Business certificate", "url": "https://files.example.test/certificate.pdf"}],
                "capacity": {"max_quantity": 700},
                "location": {"city": "Hyderabad", "locality": "Abids", "latitude": 17.385, "longitude": 78.4867},
                "service_areas": ["Abids", "Hyderabad"],
            },
        )
        assert business.status_code == 201
        assert "documents" not in business.json()
        business_id = business.json()["id"]
        assert business.json()["verification_status"] == "pending"
        pending_businesses = admin.get("/api/v1/admin/businesses")
        assert pending_businesses.status_code == 200
        submitted_profile = next(item for item in pending_businesses.json() if item["id"] == business_id)
        assert submitted_profile["documents"] == [
            {"name": "Business certificate", "url": "https://files.example.test/certificate.pdf"}
        ]
        assert admin.patch(f"/api/v1/admin/businesses/{business_id}/verification?decision=verified").status_code == 200
        unlisted_business = unlisted_provider.post(
            "/api/v1/businesses",
            json={
                "business_name": "New Test Catering",
                "description": "Catering services for local college events and organisations.",
                "categories": ["Catering"],
                "capabilities": ["buffet", "event catering"],
                "location": {"city": "Hyderabad", "locality": "Abids", "latitude": 17.385, "longitude": 78.4867},
                "service_areas": ["Abids", "Hyderabad"],
            },
        )
        unlisted_business_id = unlisted_business.json()["id"]
        assert admin.patch(
            f"/api/v1/admin/businesses/{unlisted_business_id}/verification?decision=verified"
        ).status_code == 200

        created = organizer.post(
            "/api/v1/requirements",
            json={
                "title": "College lunch service",
                "description": "Catering for a student event.",
                "location": {"city": "Hyderabad", "locality": "Abids", "latitude": 17.385, "longitude": 78.4867},
                "budget": 50000,
                "expected_quantity": 800,
            },
        )
        requirement_id = created.json()["id"]
        plan = organizer.put(
            f"/api/v1/requirements/{requirement_id}/plan",
            json={
                "components": [
                    {
                        "id": "lunch-component",
                        "title": "Lunch service",
                        "description": "Catering for event attendees.",
                        "category": "Catering",
                        "quantity": 800,
                        "priority": "essential",
                        "source": "user",
                        "dependencies": [],
                    }
                ]
            },
        )
        assert plan.status_code == 200
        over_capacity_matches = organizer.get(f"/api/v1/requirements/{requirement_id}/matches").json()
        assert [match["business"]["id"] for match in over_capacity_matches] == [unlisted_business_id]

        # A provider below the requested capacity is excluded; the user can revise quantity.
        organizer.put(
            f"/api/v1/requirements/{requirement_id}/plan",
            json={
                "components": [
                    {
                        "id": "lunch-component",
                        "title": "Lunch service",
                        "description": "Catering for event attendees.",
                        "category": "Catering",
                        "quantity": 500,
                        "priority": "essential",
                        "source": "user",
                        "dependencies": [],
                    }
                ]
            },
        )
        matches = organizer.get(f"/api/v1/requirements/{requirement_id}/matches").json()
        assert {match["business"]["id"] for match in matches} == {business_id, unlisted_business_id}
        known_capacity_score = next(match["score"] for match in matches if match["business"]["id"] == business_id)
        unknown_capacity_score = next(match["score"] for match in matches if match["business"]["id"] == unlisted_business_id)
        assert known_capacity_score > unknown_capacity_score

        requested = organizer.post(
            f"/api/v1/requirements/{requirement_id}/quote-requests",
            json={"component_id": "lunch-component", "business_id": business_id},
        )
        assert requested.status_code == 201
        assert organizer.get(f"/api/v1/requirements/{requirement_id}").json()["quotation_started"] is True
        assert organizer.get(f"/api/v1/requirements/{requirement_id}").json()["quotation_started"] is True
        locked_plan = organizer.put(
            f"/api/v1/requirements/{requirement_id}/plan",
            json={
                "components": [
                    {
                        "id": "lunch-component",
                        "title": "Changed lunch service",
                        "description": "Changed catering scope after quote request.",
                        "category": "Catering",
                        "quantity": 500,
                        "priority": "essential",
                        "source": "user",
                        "dependencies": [],
                    }
                ]
            },
        )
        assert locked_plan.status_code == 409
        assert "locked because quotation requests have begun" in locked_plan.json()["detail"]
        locked_detail = organizer.get(f"/api/v1/requirements/{requirement_id}").json()
        assert locked_detail["components"][0]["title"] == "Lunch service"
        assert len(organizer.get("/api/v1/quotes").json()) == 1
        locked_scope = organizer.patch(
            f"/api/v1/requirements/{requirement_id}",
            json={"description": "Changed scope after quotation request."},
        )
        assert locked_scope.status_code == 409
        assert "scope is locked because quotation requests have begun" in locked_scope.json()["detail"]
        assert organizer.get(f"/api/v1/requirements/{requirement_id}").json()["description"] == "Catering for a student event."
        assert organizer.get("/api/v1/dashboard").json()["pending_quotations"] == 1
        assert unlisted_provider.get("/api/v1/dashboard").json()["pending_quotations"] == 0
        assert provider.get("/api/v1/dashboard").json()["pending_quotations"] == 1
        quote_id = requested.json()["id"]
        assert organizer.post(
            f"/api/v1/requirements/{requirement_id}/quote-requests",
            json={"component_id": "lunch-component", "business_id": business_id},
        ).status_code == 409
        assert len(provider.get("/api/v1/provider/requests").json()) == 1

        submitted = provider.post(
            f"/api/v1/quotes/{quote_id}/respond",
            json={
                "amount": 42000,
                "inclusions": ["Lunch service"],
                "exclusions": ["Venue"],
                "quantities": {"meals": 500},
                "timeline": "Service both event days",
                "additional_charges": [],
                "payment_terms": "50% deposit",
            },
        )
        assert submitted.status_code == 200
        assert submitted.json()["status"] == "submitted"
        assert organizer.get(f"/api/v1/quotes/{quote_id}/messages").status_code == 200
        assert provider.post(
            f"/api/v1/quotes/{quote_id}/messages",
            json={"message": "Please confirm the service access time."},
        ).status_code == 201
        assert len(organizer.get(f"/api/v1/quotes/{quote_id}/messages").json()) == 1

        collab = organizer.post(
            f"/api/v1/requirements/{requirement_id}/collaboration",
            json={"quote_ids": [quote_id]},
        )
        assert collab.status_code == 201
        collaboration_id = collab.json()["id"]
        tasks = provider.get(f"/api/v1/collaborations/{collaboration_id}/tasks").json()
        assert len(tasks) == 1
        completed = provider.patch(f"/api/v1/tasks/{tasks[0]['id']}", json={"status": "completed"})
        assert completed.status_code == 200
        assert organizer.post(f"/api/v1/requirements/{requirement_id}/complete").status_code == 200
        review = organizer.post(
            f"/api/v1/requirements/{requirement_id}/reviews",
            json={"business_id": business_id, "rating": 5, "feedback": "Service delivered as agreed."},
        )
        assert review.status_code == 201
        assert review.json()["verified_completion"] is True

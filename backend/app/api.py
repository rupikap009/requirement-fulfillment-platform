from datetime import datetime, timezone
from math import asin, cos, radians, sin, sqrt
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.ai import analyze_requirement
from app.config import settings
from app.db import get_db
from app.models import (
    Business,
    Collaboration,
    CollaborationMember,
    Message,
    Notification,
    ProviderMatch,
    Quotation,
    QuotationMessage,
    Report,
    Requirement,
    RequirementComponent,
    Review,
    Task,
    User,
)
from app.schemas import (
    BusinessCreate,
    BusinessOut,
    AdminBusinessOut,
    AuthOut,
    CollaborationCreate,
    ComponentInput,
    ComponentOut,
    MessageCreate,
    MessageOut,
    NotificationOut,
    PlanApproval,
    QuoteOut,
    QuoteDecision,
    QuoteRequestCreate,
    QuoteResponse,
    RequirementAnalysis,
    RequirementCreate,
    RequirementDetail,
    RequirementOut,
    RequirementUpdate,
    ReportCreate,
    ReportStatus,
    AdminUserStatus,
    ReviewCreate,
    MatchOut,
    TaskCreate,
    TaskOut,
    TaskUpdate,
    QuotationMessageCreate,
    QuotationMessageOut,
    UserLogin,
    UserOut,
    UserRegister,
)
from app.security import get_current_user, hash_password, issue_access_token, require_admin, verify_password

router = APIRouter()


def fail(code: int, message: str) -> None:
    raise HTTPException(status_code=code, detail=message)


def create_notification(db: Session, user_id: str, kind: str, content: str) -> None:
    db.add(Notification(user_id=user_id, type=kind, content=content))


def dependency_graph_has_cycle(graph: dict[str, list[str]]) -> bool:
    visiting: set[str] = set()
    visited: set[str] = set()

    def visit(node: str) -> bool:
        if node in visiting:
            return True
        if node in visited:
            return False
        visiting.add(node)
        if any(dependency in graph and visit(dependency) for dependency in graph.get(node, [])):
            return True
        visiting.remove(node)
        visited.add(node)
        return False

    return any(visit(node) for node in graph if node not in visited)


def get_owned_requirement(db: Session, requirement_id: str, user: User) -> Requirement:
    requirement = db.get(Requirement, requirement_id)
    if requirement is None:
        fail(404, "Requirement not found.")
    if requirement.creator_id != user.id and not user.is_admin:
        fail(403, "You do not have access to this requirement.")
    return requirement


def get_owned_business(db: Session, business_id: str, user: User) -> Business:
    business = db.get(Business, business_id)
    if business is None:
        fail(404, "Business not found.")
    if business.owner_id != user.id and not user.is_admin:
        fail(403, "You do not manage this business.")
    return business


def get_collaboration_access(db: Session, collaboration_id: str, user: User) -> tuple[Collaboration, Requirement, set[str] | None]:
    collaboration = db.get(Collaboration, collaboration_id)
    if collaboration is None:
        fail(404, "Collaboration not found.")
    requirement = db.get(Requirement, collaboration.requirement_id)
    if requirement is None:
        fail(404, "Requirement not found.")
    if requirement.creator_id == user.id or user.is_admin:
        return collaboration, requirement, None
    members = db.scalars(
        select(CollaborationMember).where(
            CollaborationMember.collaboration_id == collaboration.id,
            CollaborationMember.user_id == user.id,
        )
    ).all()
    if not members:
        fail(403, "You are not a participant in this collaboration.")
    return collaboration, requirement, {member.business_id for member in members}


def distance_km(first: dict, second: dict) -> float | None:
    try:
        lat1, lon1 = float(first["latitude"]), float(first["longitude"])
        lat2, lon2 = float(second["latitude"]), float(second["longitude"])
    except (KeyError, TypeError, ValueError):
        return None
    lat1, lat2 = radians(lat1), radians(lat2)
    delta_lat = lat2 - lat1
    delta_lon = radians(lon2 - lon1)
    haversine = sin(delta_lat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(delta_lon / 2) ** 2
    return 6371 * 2 * asin(sqrt(haversine))


def matches_for_component(db: Session, component: RequirementComponent, requirement: Requirement) -> list[tuple[Business, float, list[str]]]:
    candidates = db.scalars(
        select(Business).where(
            Business.verification_status == "verified",
        )
    ).all()
    scored: list[tuple[Business, float, list[str]]] = []
    required_quantity = component.quantity or requirement.expected_quantity
    requirement_area = str(requirement.location.get("locality", "")).lower()
    requirement_city = str(requirement.location.get("city", "")).lower()
    for business in candidates:
        if component.category not in business.categories:
            continue
        max_quantity = business.capacity.get("max_quantity") or business.capacity.get("max_people")
        if required_quantity and isinstance(max_quantity, (int, float)) and max_quantity < required_quantity:
            continue

        explanations = ["Verified profile in the requested service category."]
        capability_score = 0.8 if component.category in business.categories else 0
        requested_terms = set(component.description.lower().split())
        provider_terms = set(" ".join(business.capabilities).lower().split())
        overlap = requested_terms.intersection(provider_terms) - {"and", "for", "the", "with", "from"}
        if overlap:
            capability_score = min(1.0, capability_score + 0.2)
            explanations.append("Profile capabilities overlap with the component description.")

        distance = distance_km(requirement.location, business.location)
        areas = {area.lower() for area in business.service_areas}
        if distance is not None:
            location_score = max(0.0, 1.0 - distance / 300)
            explanations.append(f"Approximately {distance:.1f} km from the requirement location.")
        elif requirement_area and requirement_area in areas:
            location_score = 1.0
            explanations.append("Service area includes the requested locality.")
        elif requirement_city and requirement_city in areas:
            location_score = 0.8
            explanations.append("Service area includes the requested city.")
        elif areas:
            location_score = 0.35
            explanations.append("Service area needs confirmation for this location.")
        else:
            location_score = 0.5
            explanations.append("Location coverage is not specified; confirm with the provider.")

        capacity_score = 0.5
        if required_quantity and isinstance(max_quantity, (int, float)) and max_quantity > 0:
            capacity_score = min(1.0, required_quantity / max_quantity + 0.5)
            explanations.append("Listed capacity meets the requested quantity.")
        elif required_quantity:
            capacity_score = 0.1
            explanations.append("Capacity is not listed; confirm before selecting.")
        else:
            explanations.append("Add a quantity to assess capacity fit.")

        budget_score = 0.5
        budget_min = business.price_range.get("minimum")
        budget_max = business.price_range.get("maximum")
        if component.estimated_budget is not None and (budget_min is not None or budget_max is not None):
            estimate = component.estimated_budget
            budget_score = 1.0 if (budget_min is None or estimate >= budget_min) and (budget_max is None or estimate <= budget_max) else 0.2
            explanations.append("Profile price range compared with the component estimate.")
        else:
            explanations.append("Component pricing is unknown; request a quotation.")

        availability = business.availability.get("available")
        availability_score = 1.0 if availability is True else 0.5 if availability is None else 0.0
        if availability is None:
            explanations.append("Availability has not been confirmed.")

        review_rows = db.scalars(
            select(Review).where(Review.business_id == business.id, Review.verified_completion.is_(True))
        ).all()
        reliability_score = (sum(review.rating for review in review_rows) / (5 * len(review_rows))) if review_rows else 0.5
        if not review_rows:
            explanations.append("No verified-completion reviews yet.")

        score = (
            capability_score * 0.30
            + location_score * 0.20
            + capacity_score * 0.15
            + budget_score * 0.15
            + availability_score * 0.10
            + reliability_score * 0.10
        )
        scored.append((business, round(score, 4), explanations))
    return sorted(scored, key=lambda row: row[1], reverse=True)


def set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key="assemble_session",
        value=token,
        httponly=True,
        secure=settings.app_env == "production",
        samesite="none" if settings.app_env == "production" else "lax",
        max_age=settings.access_token_minutes * 60,
        path="/",
    )


@router.post("/auth/register", response_model=AuthOut, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, response: Response, db: Session = Depends(get_db)):
    email = str(payload.email).lower()
    if db.scalar(select(User.id).where(User.email == email)):
        fail(409, "An account with this email already exists.")
    user = User(
        full_name=payload.full_name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    set_session_cookie(response, issue_access_token(user))
    return AuthOut(user=user)


@router.post("/auth/login", response_model=AuthOut)
def login(payload: UserLogin, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == str(payload.email).lower()))
    if user is None or not verify_password(payload.password, user.password_hash):
        fail(401, "Email or password is incorrect.")
    if not user.is_active:
        fail(403, "This account has been disabled.")
    set_session_cookie(response, issue_access_token(user))
    return AuthOut(user=user)


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response):
    response.delete_cookie(
        key="assemble_session",
        path="/",
        httponly=True,
        secure=settings.app_env == "production",
        samesite="none" if settings.app_env == "production" else "lax",
    )
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/auth/me", response_model=UserOut)
def get_me(user: User = Depends(get_current_user)):
    return user


@router.post("/businesses", response_model=BusinessOut, status_code=status.HTTP_201_CREATED)
def create_business(payload: BusinessCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    business = Business(owner_id=user.id, **payload.model_dump())
    db.add(business)
    db.commit()
    db.refresh(business)
    return business


@router.get("/businesses/me", response_model=list[BusinessOut])
def my_businesses(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.scalars(select(Business).where(Business.owner_id == user.id).order_by(Business.created_at.desc())).all()


@router.get("/businesses", response_model=list[BusinessOut])
def search_businesses(
    category: str | None = None,
    q: str | None = Query(default=None, max_length=120),
    location: str | None = Query(default=None, max_length=120),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = select(Business).where(
        or_(Business.verification_status == "verified", Business.owner_id == user.id)
    )
    businesses = db.scalars(query.order_by(Business.created_at.desc())).all()
    if category:
        businesses = [business for business in businesses if category in business.categories]
    if q:
        term = q.casefold()
        businesses = [
            business for business in businesses
            if term in business.business_name.casefold()
            or term in business.description.casefold()
            or any(term in capability.casefold() for capability in business.capabilities)
        ]
    if location:
        term = location.casefold()
        businesses = [
            business for business in businesses
            if term in str(business.location).casefold()
            or any(term in area.casefold() for area in business.service_areas)
        ]
    return businesses


@router.patch("/businesses/{business_id}", response_model=BusinessOut)
def update_business(
    business_id: str,
    payload: BusinessCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    business = get_owned_business(db, business_id, user)
    for key, value in payload.model_dump().items():
        setattr(business, key, value)
    business.verification_status = "pending"
    db.commit()
    db.refresh(business)
    return business


@router.get("/admin/businesses", response_model=list[AdminBusinessOut])
def verification_queue(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    return db.scalars(select(Business).where(Business.verification_status == "pending").order_by(Business.created_at)).all()


@router.patch("/admin/businesses/{business_id}/verification", response_model=AdminBusinessOut)
def verify_business(
    business_id: str,
    decision: str = Query(pattern="^(verified|rejected)$"),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    business = db.get(Business, business_id)
    if business is None:
        fail(404, "Business not found.")
    business.verification_status = decision
    create_notification(db, business.owner_id, "business_verification", f"Your business profile was {decision}.")
    db.commit()
    db.refresh(business)
    return business


@router.post("/requirements", response_model=RequirementOut, status_code=status.HTTP_201_CREATED)
def create_requirement(
    payload: RequirementCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    requirement = Requirement(creator_id=user.id, **payload.model_dump())
    db.add(requirement)
    db.commit()
    db.refresh(requirement)
    return requirement


@router.get("/requirements", response_model=list[RequirementOut])
def list_requirements(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.scalars(
        select(Requirement).where(Requirement.creator_id == user.id).order_by(Requirement.updated_at.desc())
    ).all()


@router.get("/requirements/{requirement_id}", response_model=RequirementDetail)
def get_requirement(requirement_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    requirement = get_owned_requirement(db, requirement_id, user)
    components = db.scalars(
        select(RequirementComponent).where(RequirementComponent.requirement_id == requirement.id)
    ).all()
    return RequirementDetail.model_validate({
        **RequirementOut.model_validate(requirement).model_dump(),
        "components": components,
        "quotation_started": db.scalar(select(Quotation.id).where(Quotation.requirement_id == requirement.id)) is not None,
    })


@router.patch("/requirements/{requirement_id}", response_model=RequirementOut)
def update_requirement(
    requirement_id: str,
    payload: RequirementUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    requirement = get_owned_requirement(db, requirement_id, user)
    values = payload.model_dump(exclude_unset=True)
    if values.get("status") == "completed":
        fail(400, "Use the completion endpoint after all fulfilment tasks are complete.")
    quoted_scope_fields = {
        "title", "description", "category", "location", "budget", "deadline",
        "expected_quantity", "preferences",
    }
    if quoted_scope_fields.intersection(values) and db.scalar(
        select(Quotation.id).where(Quotation.requirement_id == requirement.id)
    ):
        fail(409, "This requirement's scope is locked because quotation requests have begun. Create a separate requirement for scope changes.")
    for key, value in values.items():
        setattr(requirement, key, value)
    db.commit()
    db.refresh(requirement)
    return requirement


@router.post("/requirements/{requirement_id}/analyze", response_model=RequirementAnalysis)
async def analyze_saved_requirement(
    requirement_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    requirement = get_owned_requirement(db, requirement_id, user)
    analysis = await analyze_requirement(
        title=requirement.title,
        description=requirement.description,
        location=requirement.location,
        budget=float(requirement.budget) if requirement.budget is not None else None,
        deadline=requirement.deadline.isoformat() if requirement.deadline else None,
    )
    requirement.ai_analysis = analysis.model_dump(mode="json")
    db.commit()
    return analysis


@router.put("/requirements/{requirement_id}/plan", response_model=list[ComponentOut])
def approve_plan(
    requirement_id: str,
    payload: PlanApproval,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    requirement = get_owned_requirement(db, requirement_id, user)
    if db.scalar(select(Quotation.id).where(Quotation.requirement_id == requirement.id)):
        fail(409, "This plan is locked because quotation requests have begun. Quotation history and quoted scope cannot be changed.")
    incoming_ids = [component.id for component in payload.components if component.id]
    if len(incoming_ids) != len(set(incoming_ids)):
        fail(422, "Each component must have a unique ID.")
    existing = db.scalars(
        select(RequirementComponent).where(RequirementComponent.requirement_id == requirement.id)
    ).all()
    existing_by_id = {component.id: component for component in existing}
    for item in payload.components:
        if item.id and item.id in existing_by_id:
            component = existing_by_id[item.id]
            for key, value in item.model_dump(exclude={"id"}).items():
                setattr(component, key, value)
        else:
            component = RequirementComponent(
                id=item.id or str(uuid4()),
                requirement_id=requirement.id,
                **item.model_dump(exclude={"id"}),
            )
            db.add(component)
    keep_ids = set(incoming_ids)
    for component in existing:
        if component.id not in keep_ids:
            db.delete(component)
    db.flush()
    components = db.scalars(
        select(RequirementComponent).where(RequirementComponent.requirement_id == requirement.id)
    ).all()
    component_ids = {component.id for component in components}
    if any(not set(component.dependencies).issubset(component_ids) for component in components):
        db.rollback()
        fail(422, "A dependency points to a component outside this plan.")
    if dependency_graph_has_cycle({component.id: component.dependencies for component in components}):
        db.rollback()
        fail(422, "Requirement dependencies must form an acyclic graph.")
    requirement.status = "plan_approved"
    db.commit()
    return components


@router.get("/requirements/{requirement_id}/matches", response_model=list[MatchOut])
def match_providers(
    requirement_id: str,
    component_id: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    requirement = get_owned_requirement(db, requirement_id, user)
    if requirement.status not in {"plan_approved", "in_progress"}:
        fail(409, "Approve the fulfilment plan before searching for providers.")
    statement = select(RequirementComponent).where(RequirementComponent.requirement_id == requirement.id)
    if component_id:
        statement = statement.where(RequirementComponent.id == component_id)
    components = db.scalars(statement).all()
    matches = []
    for component in components:
        for business, score, explanation in matches_for_component(db, component, requirement):
            row = db.scalar(
                select(ProviderMatch).where(
                    ProviderMatch.component_id == component.id,
                    ProviderMatch.business_id == business.id,
                )
            )
            if row is None:
                row = ProviderMatch(
                    component_id=component.id,
                    business_id=business.id,
                    match_score=score,
                    explanation=explanation,
                )
                db.add(row)
            else:
                row.match_score = score
                row.explanation = explanation
            matches.append({
                "component_id": component.id,
                "component_title": component.title,
                "business": business,
                "score": score,
                "explanation": explanation,
            })
    db.commit()
    return matches


@router.post("/requirements/{requirement_id}/quote-requests", response_model=QuoteOut, status_code=status.HTTP_201_CREATED)
def request_quote(
    requirement_id: str,
    payload: QuoteRequestCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    requirement = get_owned_requirement(db, requirement_id, user)
    component = db.get(RequirementComponent, payload.component_id)
    business = db.get(Business, payload.business_id)
    if component is None or component.requirement_id != requirement.id:
        fail(404, "Requirement component not found.")
    if business is None or business.verification_status != "verified":
        fail(404, "Verified provider not found.")
    if component.category not in business.categories:
        fail(422, "The provider does not list this service category.")
    existing = db.scalar(
        select(Quotation.id).where(
            Quotation.component_id == component.id,
            Quotation.business_id == business.id,
            Quotation.status.in_(["requested", "submitted", "negotiating", "accepted"]),
        )
    )
    if existing:
        fail(409, "A quotation request already exists for this provider and component.")
    quote = Quotation(
        requirement_id=requirement.id,
        component_id=component.id,
        business_id=business.id,
        requested_by=user.id,
    )
    component.status = "quotation_requested"
    create_notification(db, business.owner_id, "quotation_request", f"New quotation request for {component.title}.")
    db.add(quote)
    requirement.status = "in_progress"
    db.commit()
    db.refresh(quote)
    return quote


@router.post("/quotes/{quote_id}/decline", response_model=QuoteOut)
def decline_quote_request(
    quote_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    quote = db.get(Quotation, quote_id)
    if quote is None:
        fail(404, "Quotation request not found.")
    business = get_owned_business(db, quote.business_id, user)
    if quote.status != "requested":
        fail(409, "This quotation request can no longer be declined.")
    quote.status = "declined"
    create_notification(db, quote.requested_by, "quotation_declined", f"{business.business_name} declined a quotation request.")
    db.commit()
    db.refresh(quote)
    return quote


@router.patch("/quotes/{quote_id}/status", response_model=QuoteOut)
def decide_quote(
    quote_id: str,
    payload: QuoteDecision,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    quote = db.get(Quotation, quote_id)
    if quote is None:
        fail(404, "Quotation not found.")
    if quote.requested_by != user.id:
        fail(403, "Only the requirement creator can update this quotation.")
    if quote.status not in {"submitted", "negotiating"}:
        fail(409, "This quotation cannot be revised in its current state.")
    quote.status = payload.status
    business = db.get(Business, quote.business_id)
    if business:
        create_notification(db, business.owner_id, "quotation_update", f"The organiser updated a quotation for review.")
    db.commit()
    db.refresh(quote)
    return quote


def get_quote_access(db: Session, quote_id: str, user: User) -> Quotation:
    quote = db.get(Quotation, quote_id)
    if quote is None:
        fail(404, "Quotation not found.")
    if quote.requested_by == user.id or db.scalar(
        select(Business.id).where(Business.id == quote.business_id, Business.owner_id == user.id)
    ):
        return quote
    fail(403, "You are not a participant in this quotation.")


@router.get("/quotes/{quote_id}/messages", response_model=list[QuotationMessageOut])
def list_quote_messages(
    quote_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    quote = get_quote_access(db, quote_id, user)
    return db.scalars(
        select(QuotationMessage).where(QuotationMessage.quotation_id == quote.id).order_by(QuotationMessage.created_at)
    ).all()


@router.post("/quotes/{quote_id}/messages", response_model=QuotationMessageOut, status_code=status.HTTP_201_CREATED)
def create_quote_message(
    quote_id: str,
    payload: QuotationMessageCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    quote = get_quote_access(db, quote_id, user)
    message = QuotationMessage(quotation_id=quote.id, sender_id=user.id, message=payload.message.strip())
    db.add(message)
    recipient_id = quote.requested_by
    if user.id == quote.requested_by:
        business = db.get(Business, quote.business_id)
        recipient_id = business.owner_id
    create_notification(db, recipient_id, "quotation_message", "A participant sent a quotation question or update.")
    db.commit()
    db.refresh(message)
    return message


@router.get("/quotes", response_model=list[QuoteOut])
def list_quotes(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    owned_business_ids = select(Business.id).where(Business.owner_id == user.id)
    return db.scalars(
        select(Quotation).where(
            or_(Quotation.requested_by == user.id, Quotation.business_id.in_(owned_business_ids))
        ).order_by(Quotation.updated_at.desc())
    ).all()


@router.post("/quotes/{quote_id}/respond", response_model=QuoteOut)
def respond_to_quote(
    quote_id: str,
    payload: QuoteResponse,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    quote = db.get(Quotation, quote_id)
    if quote is None:
        fail(404, "Quotation request not found.")
    business = get_owned_business(db, quote.business_id, user)
    if quote.status not in {"requested", "negotiating"}:
        fail(409, "This quotation request is no longer accepting a response.")
    for key, value in payload.model_dump().items():
        setattr(quote, key, value)
    quote.status = "submitted"
    create_notification(db, quote.requested_by, "quotation_received", f"{business.business_name} submitted a quotation.")
    db.commit()
    db.refresh(quote)
    return quote


@router.post("/requirements/{requirement_id}/collaboration", status_code=status.HTTP_201_CREATED)
def create_collaboration(
    requirement_id: str,
    payload: CollaborationCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    requirement = get_owned_requirement(db, requirement_id, user)
    existing = db.scalar(select(Collaboration.id).where(Collaboration.requirement_id == requirement.id))
    if existing:
        fail(409, "A collaboration already exists for this requirement.")
    if len(set(payload.quote_ids)) != len(payload.quote_ids):
        fail(422, "Quotation IDs must be unique.")
    quotes = db.scalars(
        select(Quotation).where(
            Quotation.requirement_id == requirement.id,
            Quotation.id.in_(payload.quote_ids),
            Quotation.status == "submitted",
        )
    ).all()
    if len(quotes) != len(payload.quote_ids):
        fail(422, "Select only quotations submitted for this requirement.")
    if len({quote.component_id for quote in quotes}) != len(quotes):
        fail(422, "Select no more than one provider quotation for each component.")

    collaboration = Collaboration(requirement_id=requirement.id, deadline=requirement.deadline)
    db.add(collaboration)
    db.flush()
    selected_components = {
        component.id: component
        for component in db.scalars(
            select(RequirementComponent).where(
                RequirementComponent.requirement_id == requirement.id,
                RequirementComponent.id.in_([quote.component_id for quote in quotes]),
            )
        ).all()
    }
    selected_component_ids = set(selected_components)
    unresolved_dependencies = {
        dependency
        for component in selected_components.values()
        for dependency in component.dependencies
        if dependency not in selected_component_ids
    }
    if unresolved_dependencies:
        prerequisites = db.scalars(
            select(RequirementComponent).where(RequirementComponent.id.in_(unresolved_dependencies))
        ).all()
        if any(component.status not in {"completed", "not_required"} for component in prerequisites):
            db.rollback()
            fail(409, "Submit a provider quotation for each upstream component before starting the collaboration.")
    business_ids = {quote.business_id for quote in quotes}
    businesses = {business.id: business for business in db.scalars(select(Business).where(Business.id.in_(business_ids))).all()}
    task_ids_by_component = {quote.component_id: str(uuid4()) for quote in quotes}
    for business in businesses.values():
        db.add(CollaborationMember(collaboration_id=collaboration.id, business_id=business.id, user_id=business.owner_id))
    for quote in quotes:
        business = businesses[quote.business_id]
        component = selected_components[quote.component_id]
        dependencies = [task_ids_by_component[dependency] for dependency in component.dependencies if dependency in task_ids_by_component]
        db.add(
            Task(
                id=task_ids_by_component[component.id],
                collaboration_id=collaboration.id,
                component_id=component.id,
                assigned_business_id=business.id,
                description=f"{component.title}: {component.description}",
                dependencies=dependencies,
            )
        )
        quote.status = "accepted"
        component.status = "confirmed"
        create_notification(db, business.owner_id, "collaboration_started", f"You were selected for {requirement.title}.")
    requirement.status = "in_progress"
    db.commit()
    return {"id": collaboration.id, "requirement_id": requirement.id, "status": collaboration.status}


@router.get("/requirements/{requirement_id}/collaboration")
def get_requirement_collaboration(
    requirement_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    requirement = get_owned_requirement(db, requirement_id, user)
    collaboration = db.scalar(select(Collaboration).where(Collaboration.requirement_id == requirement.id))
    if collaboration is None:
        fail(404, "No collaboration has been created for this requirement.")
    tasks = db.scalars(select(Task).where(Task.collaboration_id == collaboration.id)).all()
    members = db.scalars(select(CollaborationMember).where(CollaborationMember.collaboration_id == collaboration.id)).all()
    business_ids = {member.business_id for member in members}
    businesses = db.scalars(select(Business).where(Business.id.in_(business_ids))).all() if business_ids else []
    return {"collaboration": collaboration, "members": businesses, "tasks": tasks}


@router.get("/collaborations")
def list_collaborations(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    collaborations = db.scalars(
        select(Collaboration)
        .join(Requirement, Requirement.id == Collaboration.requirement_id)
        .outerjoin(CollaborationMember, CollaborationMember.collaboration_id == Collaboration.id)
        .where(or_(Requirement.creator_id == user.id, CollaborationMember.user_id == user.id))
        .distinct()
        .order_by(Collaboration.created_at.desc())
    ).all()
    results = []
    for collaboration in collaborations:
        requirement = db.get(Requirement, collaboration.requirement_id)
        members = db.scalars(
            select(CollaborationMember).where(
                CollaborationMember.collaboration_id == collaboration.id,
                CollaborationMember.user_id == user.id,
            )
        ).all()
        member_business_ids = {member.business_id for member in members}
        tasks_query = select(Task).where(Task.collaboration_id == collaboration.id)
        if member_business_ids:
            tasks_query = tasks_query.where(Task.assigned_business_id.in_(member_business_ids))
        tasks = db.scalars(tasks_query).all()
        visible_business_ids = member_business_ids or set(db.scalars(
            select(CollaborationMember.business_id).where(CollaborationMember.collaboration_id == collaboration.id)
        ).all())
        businesses = db.scalars(select(Business).where(Business.id.in_(visible_business_ids))).all() if visible_business_ids else []
        results.append({
            "id": collaboration.id,
            "requirement_id": requirement.id,
            "requirement_title": requirement.title,
            "status": collaboration.status,
            "deadline": collaboration.deadline,
            "tasks": tasks,
            "members": [{"id": business.id, "business_name": business.business_name} for business in businesses],
        })
    return results


@router.get("/collaborations/{collaboration_id}/tasks", response_model=list[TaskOut])
def list_tasks(collaboration_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    collaboration, _, member_business_id = get_collaboration_access(db, collaboration_id, user)
    statement = select(Task).where(Task.collaboration_id == collaboration.id)
    if member_business_id:
        statement = statement.where(Task.assigned_business_id.in_(member_business_id))
    return db.scalars(statement.order_by(Task.deadline.asc().nullslast())).all()


@router.post("/collaborations/{collaboration_id}/tasks", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(
    collaboration_id: str,
    payload: TaskCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    collaboration, _, member_business_id = get_collaboration_access(db, collaboration_id, user)
    business = db.get(Business, payload.assigned_business_id)
    if member_business_id and payload.assigned_business_id not in member_business_id:
        fail(403, "Providers can only add work for their assigned business.")
    member_ids = set(db.scalars(
        select(CollaborationMember.business_id).where(CollaborationMember.collaboration_id == collaboration.id)
    ).all())
    if business is None or business.id not in member_ids:
        fail(422, "Assign this task to a participating provider.")
    existing_tasks = db.scalars(select(Task).where(Task.collaboration_id == collaboration.id)).all()
    task_ids = {task.id for task in existing_tasks}
    if not set(payload.dependencies).issubset(task_ids):
        fail(422, "Task dependencies must belong to this collaboration.")
    task = Task(collaboration_id=collaboration.id, **payload.model_dump())
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


def has_dependency_cycle(tasks: list[Task], changed_id: str, dependencies: list[str]) -> bool:
    graph = {task.id: task.dependencies for task in tasks}
    graph[changed_id] = dependencies
    return dependency_graph_has_cycle(graph)


@router.patch("/tasks/{task_id}", response_model=TaskOut)
def update_task(
    task_id: str,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    task = db.get(Task, task_id)
    if task is None:
        fail(404, "Task not found.")
    collaboration, requirement, member_business_id = get_collaboration_access(db, task.collaboration_id, user)
    if member_business_id and task.assigned_business_id not in member_business_id:
        fail(403, "You can only update work assigned to your business.")
    values = payload.model_dump(exclude_unset=True)
    tasks = db.scalars(select(Task).where(Task.collaboration_id == collaboration.id)).all()
    task_ids = {entry.id for entry in tasks}
    dependencies = values.get("dependencies", task.dependencies)
    if task.id in dependencies or not set(dependencies).issubset(task_ids):
        fail(422, "Task dependencies must refer to other tasks in this collaboration.")
    if has_dependency_cycle(tasks, task.id, dependencies):
        fail(422, "Task dependencies cannot contain a cycle.")
    if values.get("status") in {"in_progress", "completed"} and dependencies:
        upstream = [entry for entry in tasks if entry.id in dependencies]
        if any(entry.status != "completed" for entry in upstream):
            fail(409, "Complete all upstream tasks before advancing this task.")
    for key, value in values.items():
        setattr(task, key, value)
    if task.status == "blocked":
        create_notification(db, requirement.creator_id, "task_blocked", f"A task is blocked: {task.description[:180]}")
        business = db.get(Business, task.assigned_business_id)
        for member in db.scalars(select(CollaborationMember).where(CollaborationMember.collaboration_id == collaboration.id)).all():
            if member.business_id != task.assigned_business_id:
                create_notification(db, member.user_id, "dependency_at_risk", f"A connected task is blocked: {task.description[:180]}")
        if business and business.owner_id != user.id:
            create_notification(db, business.owner_id, "task_blocked", f"Your task is blocked: {task.description[:180]}")
    task.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(task)
    return task


@router.get("/collaborations/{collaboration_id}/messages", response_model=list[MessageOut])
def list_messages(
    collaboration_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    collaboration, _, member_business_id = get_collaboration_access(db, collaboration_id, user)
    statement = select(Message).where(Message.collaboration_id == collaboration.id)
    if member_business_id:
        statement = statement.where(
            or_(Message.audience_business_id.is_(None), Message.audience_business_id.in_(member_business_id))
        )
    return db.scalars(statement.order_by(Message.created_at)).all()


@router.post("/collaborations/{collaboration_id}/messages", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
def create_message(
    collaboration_id: str,
    payload: MessageCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    collaboration, _, member_business_id = get_collaboration_access(db, collaboration_id, user)
    if payload.audience_business_id:
        member_ids = set(db.scalars(
            select(CollaborationMember.business_id).where(CollaborationMember.collaboration_id == collaboration.id)
        ).all())
        if payload.audience_business_id not in member_ids:
            fail(422, "Message audience must be a participating provider.")
        if member_business_id and payload.audience_business_id not in member_business_id:
            fail(403, "Providers cannot send private messages to another provider.")
    message = Message(
        collaboration_id=collaboration.id,
        sender_id=user.id,
        audience_business_id=payload.audience_business_id,
        message=payload.message.strip(),
    )
    db.add(message)
    requirement = db.get(Requirement, collaboration.requirement_id)
    if member_business_id:
        create_notification(db, requirement.creator_id, "collaboration_message", "A provider sent a workspace update.")
    else:
        for member in db.scalars(select(CollaborationMember).where(CollaborationMember.collaboration_id == collaboration.id)).all():
            if payload.audience_business_id is None or payload.audience_business_id == member.business_id:
                create_notification(db, member.user_id, "collaboration_message", "A workspace update was posted.")
    db.commit()
    db.refresh(message)
    return message


@router.post("/requirements/{requirement_id}/complete", response_model=RequirementOut)
def complete_requirement(
    requirement_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    requirement = get_owned_requirement(db, requirement_id, user)
    collaboration = db.scalar(select(Collaboration).where(Collaboration.requirement_id == requirement.id))
    if collaboration is None:
        fail(409, "Create a provider collaboration before confirming completion.")
    tasks = db.scalars(select(Task).where(Task.collaboration_id == collaboration.id)).all()
    if not tasks or any(task.status != "completed" for task in tasks):
        fail(409, "All agreed tasks must be completed before confirming the requirement.")
    requirement.status = "completed"
    collaboration.status = "completed"
    for quote in db.scalars(select(Quotation).where(Quotation.requirement_id == requirement.id, Quotation.status == "accepted")).all():
        quote.status = "completed"
        business = db.get(Business, quote.business_id)
        if business:
            create_notification(db, business.owner_id, "work_completed", f"Completion was confirmed for {requirement.title}.")
    db.commit()
    db.refresh(requirement)
    return requirement


@router.post("/requirements/{requirement_id}/reviews", status_code=status.HTTP_201_CREATED)
def create_review(
    requirement_id: str,
    payload: ReviewCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    requirement = get_owned_requirement(db, requirement_id, user)
    if requirement.status != "completed":
        fail(409, "Reviews are available after confirmed completion.")
    quote = db.scalar(
        select(Quotation).where(
            Quotation.requirement_id == requirement.id,
            Quotation.business_id == payload.business_id,
            Quotation.status == "completed",
        )
    )
    if quote is None:
        fail(403, "Reviews can only be submitted for a provider with confirmed work.")
    review = Review(
        requirement_id=requirement.id,
        business_id=payload.business_id,
        reviewer_id=user.id,
        rating=payload.rating,
        feedback=payload.feedback.strip(),
        verified_completion=True,
    )
    db.add(review)
    db.commit()
    db.refresh(review)
    return review


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(
    unread_only: bool = False,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    statement = select(Notification).where(Notification.user_id == user.id)
    if unread_only:
        statement = statement.where(Notification.read_at.is_(None))
    return db.scalars(statement.order_by(Notification.created_at.desc()).limit(100)).all()


@router.patch("/notifications/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    notification = db.get(Notification, notification_id)
    if notification is None or notification.user_id != user.id:
        fail(404, "Notification not found.")
    notification.read_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(notification)
    return notification


@router.get("/admin/requirements", response_model=list[RequirementOut])
def admin_requirements(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    return db.scalars(select(Requirement).order_by(Requirement.created_at.desc()).limit(200)).all()


@router.get("/provider/requests")
def provider_requests(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    business_ids = db.scalars(select(Business.id).where(Business.owner_id == user.id)).all()
    if not business_ids:
        return []
    quotes = db.scalars(
        select(Quotation)
        .where(Quotation.business_id.in_(business_ids), Quotation.status.in_(["requested", "submitted", "negotiating"]))
        .order_by(Quotation.created_at.desc())
    ).all()
    result = []
    for quote in quotes:
        requirement = db.get(Requirement, quote.requirement_id)
        component = db.get(RequirementComponent, quote.component_id)
        result.append({
            "quotation": quote,
            "requirement": {
                "id": requirement.id,
                "title": requirement.title,
                "location": requirement.location,
                "deadline": requirement.deadline,
                "budget": requirement.budget,
            },
            "component": component,
        })
    return result


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    requirements = db.scalars(select(Requirement).where(Requirement.creator_id == user.id)).all()
    business_ids = db.scalars(select(Business.id).where(Business.owner_id == user.id)).all()
    requirement_ids = [item.id for item in requirements]
    pending_quotations = db.scalar(
        select(func.count(Quotation.id)).where(
            or_(
                (Quotation.requested_by == user.id)
                & Quotation.status.in_(["requested", "submitted", "negotiating"]),
                Quotation.business_id.in_(business_ids or [""]) & (Quotation.status == "requested"),
            )
        )
    )
    collaborations = db.scalars(
        select(Collaboration)
        .join(Requirement, Requirement.id == Collaboration.requirement_id)
        .outerjoin(CollaborationMember, CollaborationMember.collaboration_id == Collaboration.id)
        .where(or_(Requirement.creator_id == user.id, CollaborationMember.user_id == user.id))
        .distinct()
    ).all()
    unread_count = db.query(Notification).filter(Notification.user_id == user.id, Notification.read_at.is_(None)).count()
    return {
        "active_requirements": sum(item.status not in {"completed", "cancelled"} for item in requirements),
        "pending_quotations": pending_quotations or 0,
        "active_collaborations": sum(item.status == "active" for item in collaborations),
        "upcoming_deadlines": [
            {"id": item.id, "title": item.title, "deadline": item.deadline}
            for item in sorted(
                (entry for entry in requirements if entry.deadline and entry.status not in {"completed", "cancelled"}),
                key=lambda entry: entry.deadline,
            )[:5]
        ],
        "unread_notifications": unread_count,
        "requirement_count": len(requirement_ids),
    }


@router.post("/reports", status_code=status.HTTP_201_CREATED)
def create_report(
    payload: ReportCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    target = db.get(Business if payload.target_type == "business" else Requirement, payload.target_id)
    if target is None:
        fail(404, "Reported item not found.")
    report = Report(reporter_id=user.id, **payload.model_dump())
    db.add(report)
    db.commit()
    db.refresh(report)
    return report


@router.get("/admin/reports")
def list_reports(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    return db.scalars(select(Report).where(Report.status == "open").order_by(Report.created_at)).all()


@router.patch("/admin/reports/{report_id}")
def update_report(
    report_id: str,
    payload: ReportStatus,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    report = db.get(Report, report_id)
    if report is None:
        fail(404, "Report not found.")
    report.status = payload.status
    db.commit()
    db.refresh(report)
    return report


@router.get("/admin/users")
def list_users(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    users = db.scalars(select(User).order_by(User.created_at.desc()).limit(500)).all()
    return [
        {"id": user.id, "full_name": user.full_name, "email": user.email, "is_active": user.is_active, "is_admin": user.is_admin, "created_at": user.created_at}
        for user in users
    ]


@router.patch("/admin/users/{user_id}/status")
def update_user_status(
    user_id: str,
    payload: AdminUserStatus,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    target = db.get(User, user_id)
    if target is None:
        fail(404, "User not found.")
    if target.is_admin and not payload.is_active:
        fail(409, "Administrator accounts cannot be disabled through this endpoint.")
    target.is_active = payload.is_active
    db.commit()
    return {"id": target.id, "is_active": target.is_active}

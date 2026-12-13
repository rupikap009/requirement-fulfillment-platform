from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class UserRegister(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(ORMModel):
    id: str
    full_name: str
    email: EmailStr
    is_admin: bool
    created_at: datetime


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class AuthOut(BaseModel):
    user: UserOut


class BusinessCreate(BaseModel):
    business_name: str = Field(min_length=2, max_length=180)
    description: str = Field(min_length=20, max_length=4000)
    categories: list[str] = Field(min_length=1, max_length=12)
    capabilities: list[str] = Field(default_factory=list, max_length=40)
    capacity: dict = Field(default_factory=dict)
    location: dict = Field(default_factory=dict)
    service_areas: list[str] = Field(default_factory=list, max_length=40)
    availability: dict = Field(default_factory=dict)
    operating_hours: dict = Field(default_factory=dict)
    contact_info: dict = Field(default_factory=dict)
    price_range: dict = Field(default_factory=dict)
    portfolio: list[dict] = Field(default_factory=list, max_length=20)
    documents: list[dict] = Field(default_factory=list, max_length=20)


class BusinessOut(ORMModel):
    id: str
    owner_id: str
    business_name: str
    description: str
    categories: list[str]
    capabilities: list[str]
    capacity: dict
    location: dict
    service_areas: list[str]
    availability: dict
    operating_hours: dict
    contact_info: dict
    price_range: dict
    portfolio: list[dict]
    verification_status: str
    created_at: datetime


class AdminBusinessOut(BusinessOut):
    documents: list[dict]


class RequirementCreate(BaseModel):
    title: str = Field(min_length=3, max_length=180)
    description: str = Field(min_length=10, max_length=8000)
    category: str | None = Field(default=None, max_length=100)
    location: dict = Field(default_factory=dict)
    budget: float | None = Field(default=None, ge=0, le=1_000_000_000)
    deadline: datetime | None = None
    expected_quantity: int | None = Field(default=None, ge=1, le=10_000_000)
    preferences: dict = Field(default_factory=dict)


class RequirementUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=180)
    description: str | None = Field(default=None, min_length=10, max_length=8000)
    category: str | None = Field(default=None, max_length=100)
    location: dict | None = None
    budget: float | None = Field(default=None, ge=0, le=1_000_000_000)
    deadline: datetime | None = None
    expected_quantity: int | None = Field(default=None, ge=1, le=10_000_000)
    preferences: dict | None = None
    status: Literal["draft", "plan_approved", "in_progress", "cancelled"] | None = None


class ComponentInput(BaseModel):
    id: str | None = None
    title: str = Field(min_length=2, max_length=180)
    description: str = Field(min_length=3, max_length=3000)
    category: str = Field(min_length=2, max_length=100)
    quantity: int | None = Field(default=None, ge=1, le=10_000_000)
    estimated_budget: float | None = Field(default=None, ge=0)
    priority: Literal["essential", "optional"] = "essential"
    source: Literal["user", "ai"] = "user"
    dependencies: list[str] = Field(default_factory=list, max_length=50)


class RequirementOut(ORMModel):
    id: str
    creator_id: str
    title: str
    description: str
    category: str | None
    location: dict
    budget: float | None
    deadline: datetime | None
    expected_quantity: int | None
    preferences: dict
    ai_analysis: dict | None
    status: str
    created_at: datetime


class ComponentOut(ORMModel):
    id: str
    requirement_id: str
    title: str
    description: str
    category: str
    quantity: int | None
    estimated_budget: float | None
    priority: str
    source: str
    dependencies: list[str]
    status: str


class RequirementDetail(RequirementOut):
    components: list[ComponentOut]
    quotation_started: bool = False
    quotation_started: bool = False


class ClarificationQuestion(BaseModel):
    question: str = Field(min_length=3, max_length=500)
    reason: str = Field(min_length=3, max_length=500)


class SuggestedComponent(BaseModel):
    title: str = Field(min_length=2, max_length=180)
    description: str = Field(min_length=3, max_length=3000)
    category: str = Field(min_length=2, max_length=100)
    quantity: int | None = Field(default=None, ge=1)
    estimated_budget: float | None = Field(default=None, ge=0)
    priority: Literal["essential", "optional"] = "optional"
    source: Literal["ai"] = "ai"
    depends_on_titles: list[str] = Field(default_factory=list)


class RequirementAnalysis(BaseModel):
    project_type: str | None = Field(default=None, max_length=180)
    understood_outcome: str = Field(min_length=3, max_length=2000)
    extracted_constraints: dict = Field(default_factory=dict)
    clarification_questions: list[ClarificationQuestion] = Field(default_factory=list, max_length=12)
    suggested_components: list[SuggestedComponent] = Field(default_factory=list, max_length=40)
    assumptions: list[str] = Field(default_factory=list, max_length=20)


class PlanApproval(BaseModel):
    components: list[ComponentInput] = Field(min_length=1, max_length=40)

    @model_validator(mode="after")
    def dependencies_must_reference_included_components(self):
        ids = {component.id for component in self.components if component.id}
        for component in self.components:
            missing = set(component.dependencies) - ids
            if missing:
                raise ValueError("Component dependencies must reference included component IDs.")
        return self


class MatchOut(BaseModel):
    component_id: str
    component_title: str
    business: BusinessOut
    score: float
    explanation: list[str]


class QuoteDecision(BaseModel):
    status: Literal["declined", "negotiating"]


class QuoteRequestCreate(BaseModel):
    component_id: str
    business_id: str


class QuoteResponse(BaseModel):
    amount: float = Field(ge=0, le=1_000_000_000)
    inclusions: list[str] = Field(default_factory=list, max_length=100)
    exclusions: list[str] = Field(default_factory=list, max_length=100)
    quantities: dict = Field(default_factory=dict)
    timeline: str = Field(min_length=2, max_length=500)
    additional_charges: list[dict] = Field(default_factory=list, max_length=50)
    payment_terms: str | None = Field(default=None, max_length=1000)
    terms: str | None = Field(default=None, max_length=5000)


class QuoteOut(ORMModel):
    id: str
    requirement_id: str
    component_id: str
    business_id: str
    requested_by: str
    amount: float | None
    inclusions: list[str]
    exclusions: list[str]
    quantities: dict
    timeline: str | None
    additional_charges: list[dict]
    payment_terms: str | None
    terms: str | None
    status: str
    created_at: datetime


class CollaborationCreate(BaseModel):
    quote_ids: list[str] = Field(min_length=1, max_length=40)


class TaskCreate(BaseModel):
    description: str = Field(min_length=3, max_length=3000)
    assigned_business_id: str
    component_id: str | None = None
    dependencies: list[str] = Field(default_factory=list, max_length=40)
    deadline: datetime | None = None


class TaskUpdate(BaseModel):
    description: str | None = Field(default=None, min_length=3, max_length=3000)
    dependencies: list[str] | None = Field(default=None, max_length=40)
    deadline: datetime | None = None
    status: Literal["not_started", "awaiting_confirmation", "in_progress", "blocked", "completed", "cancelled"] | None = None


class TaskOut(ORMModel):
    id: str
    collaboration_id: str
    component_id: str | None
    assigned_business_id: str
    description: str
    dependencies: list[str]
    deadline: datetime | None
    status: str
    updated_at: datetime


class MessageCreate(BaseModel):
    message: str = Field(min_length=1, max_length=5000)
    audience_business_id: str | None = None


class MessageOut(ORMModel):
    id: str
    collaboration_id: str
    sender_id: str
    audience_business_id: str | None
    message: str
    created_at: datetime


class QuotationMessageCreate(BaseModel):
    message: str = Field(min_length=1, max_length=3000)


class QuotationMessageOut(ORMModel):
    id: str
    quotation_id: str
    sender_id: str
    message: str
    created_at: datetime


class ReviewCreate(BaseModel):
    business_id: str
    rating: int = Field(ge=1, le=5)
    feedback: str = Field(min_length=3, max_length=3000)


class NotificationOut(ORMModel):
    id: str
    type: str
    content: str
    read_at: datetime | None
    created_at: datetime


class ReportCreate(BaseModel):
    target_type: Literal["business", "requirement"]
    target_id: str
    reason: str = Field(min_length=3, max_length=100)
    description: str = Field(min_length=10, max_length=3000)


class ReportStatus(BaseModel):
    status: Literal["resolved", "dismissed"]


class AdminUserStatus(BaseModel):
    is_active: bool

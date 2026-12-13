import httpx
from fastapi import HTTPException, status
from pydantic import ValidationError
from json import JSONDecodeError

from app.config import settings
from app.schemas import RequirementAnalysis


async def analyze_requirement(
    *,
    title: str,
    description: str,
    location: dict,
    budget: float | None,
    deadline: str | None,
) -> RequirementAnalysis:
    if not settings.gemini_api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI analysis is not configured. Add GEMINI_API_KEY to the server environment.",
        )

    prompt = f"""
You are an operational planning assistant. Analyze this real-world requirement.
Return only JSON with keys: project_type, understood_outcome, extracted_constraints,
clarification_questions, suggested_components, assumptions.
Each suggested component must contain title, description, category, quantity,
estimated_budget, priority, source (always "ai"), and depends_on_titles.
Only suggest components that are plausible for the stated outcome. Never invent
provider names, prices, availability, reviews, verification, or facts the user
did not provide. Mark estimates as unknown unless the user supplied enough
information. Ask concise clarification questions only when answers would materially
change the plan. Components are suggestions, not mandatory.

Title: {title}
Description: {description}
Location: {location}
Budget: {budget if budget is not None else "not specified"}
Deadline: {deadline if deadline else "not specified"}
"""
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.gemini_model}:generateContent"
    try:
        async with httpx.AsyncClient(timeout=45) as client:
            response = await client.post(
                url,
                params={"key": settings.gemini_api_key},
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"responseMimeType": "application/json"},
                },
            )
            response.raise_for_status()
            payload = response.json()
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The AI provider rejected the analysis request.",
        ) from exc
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The AI provider could not be reached.",
        ) from exc
    except JSONDecodeError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The AI provider returned an invalid response.",
        ) from exc

    candidates = payload.get("candidates") or []
    parts = candidates[0].get("content", {}).get("parts", []) if candidates else []
    text = next((part.get("text") for part in parts if isinstance(part.get("text"), str)), None)
    if not text:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="The AI provider returned no analysis.")
    try:
        return RequirementAnalysis.model_validate_json(text)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The AI provider returned analysis that did not match the required schema.",
        ) from exc

from fastapi import APIRouter, HTTPException

from polyschema_be.models.chat import ChatRequest, ChatResponse
from polyschema_be.services import ai, limits, turnstile
from polyschema_be.services.prompts import build_messages

router = APIRouter()


# Leaving out null fields matches the frontend, where they are simply missing.
@router.post("/chat", response_model_exclude_none=True)
def chat(request: ChatRequest, visitor: limits.Visitor) -> ChatResponse:
    try:
        turnstile.check_human(request.human_token)
    except turnstile.NotHuman as error:
        raise HTTPException(403, str(error)) from error

    messages = build_messages(request)
    held = ai.highest_cost(messages)

    try:
        day = limits.reserve(visitor, held)
    except limits.LimitReached as error:
        raise HTTPException(429, str(error)) from error

    try:
        answer, cost = ai.ask(messages)
    except ai.AIError as error:
        # After other errors OpenAI may still charge us, so the held cost stays.
        if isinstance(error, ai.AINotReady):
            limits.refund(day, visitor, held)
        raise HTTPException(error.status, str(error)) from error

    limits.settle(day, visitor, held, cost)
    return answer

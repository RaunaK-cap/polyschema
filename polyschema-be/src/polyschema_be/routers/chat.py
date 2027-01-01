from itertools import chain

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from polyschema_be.models.chat import ChatRequest
from polyschema_be.services import ai, code, limits, turnstile
from polyschema_be.services.prompts import build_messages

router = APIRouter()


@router.post("/chat")
def chat(request: ChatRequest, visitor: limits.Visitor) -> StreamingResponse:
    """Sends one JSON object per line: first the answer, then each file when it is ready."""
    try:
        turnstile.check_human(request.human_token)
    except turnstile.NotHuman as error:
        raise HTTPException(403, str(error)) from error

    messages = build_messages(request)
    held = ai.highest_cost(messages) + code.highest_cost()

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

    files = []
    if answer.new_schema:
        files = code.stream_files(answer.new_schema, day, visitor, held, cost)
    else:
        limits.settle(day, visitor, held, cost)
    return StreamingResponse(map(to_line, chain([answer], files)), media_type="application/x-ndjson")


def to_line(item: BaseModel) -> str:
    # Leaving out null fields matches the frontend, where they are simply missing.
    return item.model_dump_json(by_alias=True, exclude_none=True) + "\n"

from typing import Annotated, Literal

from pydantic import Field, StringConstraints

from polyschema_be.models.schema import CamelModel, Note, Schema

Message = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30_000)
]


class PastMessage(CamelModel):
    role: Literal["user", "assistant"]
    text: str = Field(max_length=4_000)


class ChatRequest(CamelModel):
    """What the frontend sends."""

    message: Message
    history: list[PastMessage] = Field(default=[], max_length=10)
    current_schema: Schema | None = None
    selected: str | None = Field(default=None, max_length=200)
    human_token: str | None = Field(default=None, max_length=2048)


class ChatResponse(CamelModel):
    """What the AI must return, and what we send back to the frontend."""

    reply: str = Field(max_length=5_000, description="The message shown in the chat.")
    # Pydantic already uses the name "schema", so only the JSON calls it that.
    new_schema: Schema | None = Field(
        default=None,
        alias="schema",
        description="The full schema if it was created or changed, otherwise null.",
    )
    notes: list[Note] = Field(max_length=50)


# One for each card on the canvas. They match TargetId in the frontend.
Target = Literal["postgres", "queries", "prisma", "drizzle", "convex", "sqlalchemy", "diesel"]


class CodeAnswer(CamelModel):
    """What the AI must return when it writes one file."""

    code: str = Field(min_length=1, max_length=100_000, description="The whole file.")
    notes: list[Note] = Field(max_length=10)


class CodeFile(CodeAnswer):
    """One finished file, as we send it to the frontend."""

    target: Target


class Usage(CamelModel):
    limit: int
    used: int
    left: int

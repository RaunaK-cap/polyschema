import logging

from openai import APITimeoutError, OpenAI, OpenAIError
from pydantic import BaseModel, ValidationError

from polyschema_be.core.config import settings
from polyschema_be.models.chat import ChatResponse
from polyschema_be.services.prompts import INSTRUCTIONS
from polyschema_be.services.validate import find_problems

logger = logging.getLogger(__name__)

ATTEMPTS = 2


class AIError(Exception):
    """The AI failed. The message is safe to show to the user."""

    status = 502


class AITimeout(AIError):
    status = 504


class AINotReady(AIError):
    status = 503


def ask(messages: list[dict[str, str]]) -> tuple[ChatResponse, float]:
    """Returns the AI's answer and what it cost in dollars."""
    cost = 0.0
    for _ in range(ATTEMPTS):
        answer, price = call_openai(
            messages, INSTRUCTIONS, ChatResponse, settings.max_output_tokens
        )
        cost += price
        problems = find_problems(answer.new_schema) if answer.new_schema else []
        if not problems:
            return answer, cost

        logger.warning("The AI returned a bad schema: %s", problems)
        # Show the AI its own answer and what is wrong, then ask again.
        messages = [
            *messages,
            {"role": "assistant", "content": answer.model_dump_json(by_alias=True)},
            {"role": "user", "content": "Fix these problems:\n" + "\n".join(problems[:50])},
        ]
    raise AIError("The AI couldn't make a valid schema. Try again or simplify it.")


def call_openai[Answer: BaseModel](
    messages: list[dict[str, str]],
    instructions: str,
    answer_format: type[Answer],
    max_tokens: int,
) -> tuple[Answer, float]:
    """Asks once. The answer always has the shape of answer_format."""
    key = settings.openai_api_key.get_secret_value()
    if not key:
        raise AINotReady("The AI isn't set up yet. Add OPENAI_API_KEY to .env.")

    try:
        # Every retry can cost money, so we do our own instead of the SDK's.
        client = OpenAI(api_key=key, timeout=settings.openai_timeout, max_retries=0)
        response = client.responses.parse(
            model=settings.openai_model,
            instructions=instructions,
            input=messages,
            text_format=answer_format,
            max_output_tokens=max_tokens,
            reasoning={"effort": "low"},
            store=False,
        )
    except APITimeoutError as error:
        raise AITimeout("The AI took too long. Try a smaller schema.") from error
    except ValidationError as error:
        # The answer was cut off, or it broke one of our length limits.
        logger.warning("The AI's answer didn't fit: %s", error.errors(include_input=False)[:3])
        raise AIError("The AI's answer was too long or incomplete. Try a smaller schema.") from error
    except OpenAIError as error:
        logger.exception("OpenAI failed")
        raise AIError("The AI isn't available right now. Try again soon.") from error

    if response.output_parsed is None:
        raise AIError("The AI couldn't answer that. Try asking in another way.")

    usage = response.usage
    return response.output_parsed, price_of(usage.input_tokens, usage.output_tokens)


def price_of(input_tokens: int, output_tokens: int) -> float:
    return (
        input_tokens * settings.input_price + output_tokens * settings.output_price
    ) / 1_000_000


def highest_cost(messages: list[dict[str, str]]) -> float:
    """The most one request could cost, if the AI needs every attempt."""
    # A token is about four characters. One per byte is safe for any language.
    size = len(INSTRUCTIONS) + sum(len(item["content"].encode()) for item in messages)
    # The JSON format counts as input too, and a second attempt re-reads the first answer.
    size += 10_000 + settings.max_output_tokens
    return ATTEMPTS * price_of(size, settings.max_output_tokens)

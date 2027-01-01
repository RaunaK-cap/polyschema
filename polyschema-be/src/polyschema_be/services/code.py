"""The AI writes one file for each card on the canvas, all at the same time."""

import logging
import re
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor, as_completed
from queue import Queue
from threading import Thread

from polyschema_be.core.config import settings
from polyschema_be.models.chat import CodeAnswer, CodeFile
from polyschema_be.models.schema import Schema
from polyschema_be.services import ai, limits
from polyschema_be.services.prompts import CODE_INSTRUCTIONS, FILES

logger = logging.getLogger(__name__)


def stream_files(schema: Schema, day: str, visitor: str, held: float, spent: float) -> Iterator[CodeFile]:
    """Gives back each file as soon as it is ready. A file that failed is left out."""
    ready: Queue[CodeFile | None] = Queue()

    def work() -> None:
        cost = spent
        try:
            with ThreadPoolExecutor(len(FILES)) as pool:
                jobs = [pool.submit(write_file, target, schema) for target in FILES]
                for job in as_completed(jobs):
                    file, price = job.result()
                    cost += price
                    if file:
                        ready.put(file)
            limits.settle(day, visitor, held, cost)
        finally:
            ready.put(None)

    # If the visitor leaves, this still finishes and saves the real cost.
    Thread(target=work, daemon=True).start()
    return iter(ready.get, None)


def write_file(target: str, schema: Schema) -> tuple[CodeFile | None, float]:
    """Returns the file, or None if the AI failed, and what it cost in dollars."""
    instructions = f"{CODE_INSTRUCTIONS}\n\nThe file to write:\n{FILES[target]}"
    data = schema.model_dump_json(by_alias=True, exclude_none=True)
    messages = [{"role": "user", "content": f"Schema:\n{data}"}]
    try:
        answer, cost = ai.call_openai(
            messages, instructions, CodeAnswer, settings.max_code_tokens
        )
    except ai.AIError:
        # We can't know what it cost, so count the most it could be.
        return None, highest_cost_of_one(len(data.encode()))

    missing = missing_tables(answer.code, schema)
    if missing:
        logger.warning("The %s file is missing tables: %s", target, missing)
        return None, cost
    return CodeFile(target=target, code=answer.code, notes=answer.notes), cost


def missing_tables(code: str, schema: Schema) -> list[str]:
    """Ignores capitals and underscores, because some files must rename tables."""
    plain = simplify(code)
    return [table.name for table in schema.tables if simplify(table.name) not in plain]


def simplify(text: str) -> str:
    return re.sub(r"[\W_]", "", text).lower()


def highest_cost() -> float:
    """The most that all the files for one message could cost."""
    # The schema comes from the AI, so it can't be longer than the AI's answer.
    return len(FILES) * highest_cost_of_one(settings.max_output_tokens)


def highest_cost_of_one(schema_size: int) -> float:
    # The instructions and the JSON format count as input too.
    return ai.price_of(schema_size + 10_000, settings.max_code_tokens)

import sqlite3
from contextlib import closing
from datetime import UTC, datetime
from ipaddress import IPv6Address, ip_address
from typing import Annotated

from fastapi import Depends, Request

from polyschema_be.core.config import settings
from polyschema_be.models.chat import Usage

CREATE_TABLE = """
CREATE TABLE IF NOT EXISTS usage (
    day TEXT NOT NULL,
    visitor TEXT NOT NULL,
    messages INTEGER NOT NULL DEFAULT 0,
    cost REAL NOT NULL DEFAULT 0,
    PRIMARY KEY (day, visitor)
)
"""


class LimitReached(Exception):
    """The message is safe to show to the user."""


def get_visitor(request: Request) -> str:
    """Tells visitors apart by their IP address."""
    host = request.client.host if request.client else "unknown"
    # Only read this header when we chose it, because anyone can send a fake one.
    if settings.client_ip_header:
        host = request.headers.get(settings.client_ip_header, host)
    try:
        address = ip_address(host)
    except ValueError:
        return host
    if isinstance(address, IPv6Address):
        if address.ipv4_mapped:
            return str(address.ipv4_mapped)
        # One home gets billions of IPv6 addresses. The first half stays the same.
        return address.exploded[:19]
    return host


Visitor = Annotated[str, Depends(get_visitor)]


def get_usage(visitor: str) -> Usage:
    with closing(connect()) as db:
        used = messages_today(db, visitor)
    limit = settings.messages_per_visitor
    return Usage(limit=limit, used=used, left=max(0, limit - used))


def reserve(visitor: str, cost: float) -> str:
    """Counts the message and holds its highest possible cost, like a hotel deposit.

    Returns the day it was counted on, which settle and refund need.
    """
    day = today()
    with closing(connect()) as db:
        # Locks the file, so two requests can't both take the last place.
        db.execute("BEGIN IMMEDIATE")
        if messages_today(db, visitor) >= settings.messages_per_visitor:
            raise LimitReached("You've used all your AI messages for today.")

        spent = db.execute("SELECT SUM(cost) FROM usage WHERE day = ?", (day,)).fetchone()[0]
        if (spent or 0) + cost > settings.daily_budget:
            raise LimitReached("Polyschema has used its AI budget for today. Come back tomorrow.")

        db.execute("DELETE FROM usage WHERE day < ?", (day,))
        db.execute(
            """
            INSERT INTO usage (day, visitor, messages, cost) VALUES (?, ?, 1, ?)
            ON CONFLICT (day, visitor)
            DO UPDATE SET messages = messages + 1, cost = cost + excluded.cost
            """,
            (day, visitor, cost),
        )
        db.execute("COMMIT")
    return day


def settle(day: str, visitor: str, held: float, real: float) -> None:
    """Replaces the held cost with the real one."""
    change(day, visitor, messages=0, cost=real - held)


def refund(day: str, visitor: str, held: float) -> None:
    """Gives the message and its cost back, for when OpenAI was never called."""
    change(day, visitor, messages=-1, cost=-held)


def change(day: str, visitor: str, messages: int, cost: float) -> None:
    with closing(connect()) as db:
        db.execute(
            "UPDATE usage SET messages = messages + ?, cost = cost + ? WHERE day = ? AND visitor = ?",
            (messages, cost, day, visitor),
        )


def messages_today(db: sqlite3.Connection, visitor: str) -> int:
    row = db.execute(
        "SELECT messages FROM usage WHERE day = ? AND visitor = ?", (today(), visitor)
    ).fetchone()
    return row[0] if row else 0


def connect() -> sqlite3.Connection:
    # With isolation_level=None, a change is saved at once unless we write BEGIN.
    db = sqlite3.connect(settings.database_path, timeout=10, isolation_level=None)
    db.execute(CREATE_TABLE)
    return db


def today() -> str:
    return datetime.now(UTC).date().isoformat()

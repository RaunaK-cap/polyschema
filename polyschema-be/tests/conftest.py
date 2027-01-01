from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from polyschema_be.core.config import settings
from polyschema_be.main import app
from polyschema_be.models.chat import CodeAnswer
from polyschema_be.services import ai


def column(name, kind="integer", **extra):
    return {
        "name": name,
        "type": {"kind": kind, "args": [], "array": False},
        "nullable": False,
        "unique": False,
        **extra,
    }


def link(table, name="id", on_delete="cascade"):
    return {"table": table, "column": name, "onDelete": on_delete, "onUpdate": "no action"}


def blog(points_to="users"):
    """A small schema: posts that belong to users."""
    return {
        "source": "SQL",
        "enums": [],
        "tables": [
            {"name": "users", "columns": [column("id")], "primaryKey": ["id"], "indexes": []},
            {
                "name": "posts",
                "columns": [column("id"), column("user_id", references=link(points_to))],
                "primaryKey": ["id"],
                "indexes": [],
            },
        ],
    }


@pytest.fixture(autouse=True)
def test_settings(tmp_path, monkeypatch):
    """Every test gets an empty database, fixed limits and no real key."""
    monkeypatch.setattr(settings, "database_path", str(tmp_path / "usage.db"))
    monkeypatch.setattr(settings, "openai_api_key", type(settings.openai_api_key)("test"))
    monkeypatch.setattr(settings, "turnstile_secret", type(settings.turnstile_secret)(""))
    monkeypatch.setattr(settings, "client_ip_header", "")
    monkeypatch.setattr(settings, "messages_per_visitor", 3)
    monkeypatch.setattr(settings, "daily_budget", 1.0)


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def fake_openai(monkeypatch):
    """Replaces OpenAI, so tests are free. Put answers or errors in the list."""
    answers, calls = [], []
    # What the AI writes for each file. Every call to write one is kept in file_calls.
    files, file_calls = {"code": "users posts", "notes": []}, []

    def parse(**arguments):
        if arguments["text_format"] is CodeAnswer:
            file_calls.append(arguments)
            answer = files.get("error") or files
        else:
            calls.append(arguments)
            answer = answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return SimpleNamespace(
            output_parsed=answer and arguments["text_format"].model_validate(answer),
            usage=SimpleNamespace(input_tokens=1000, output_tokens=2000),
        )

    fake = SimpleNamespace(responses=SimpleNamespace(parse=parse))
    monkeypatch.setattr(ai, "OpenAI", lambda **_: fake)
    return SimpleNamespace(answers=answers, calls=calls, files=files, file_calls=file_calls)

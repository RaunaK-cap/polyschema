from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

import pytest
from openai.lib._pydantic import to_strict_json_schema

from conftest import blog, column, link
from polyschema_be.models.chat import ChatResponse
from polyschema_be.models.schema import Schema
from polyschema_be.services import limits
from polyschema_be.services.validate import find_problems


def problems_with(*columns, **table):
    """Checks the blog after adding columns to posts or changing the table."""
    schema = blog()
    schema["tables"][1]["columns"] += columns
    schema["tables"][1] |= table
    return find_problems(Schema.model_validate(schema))


def test_good_schema_has_no_problems():
    assert problems_with() == []


@pytest.mark.parametrize(
    ("columns", "table", "problem"),
    [
        ([column("id")], {}, "two columns named id"),
        ([column("a", references=link("ghosts"))], {}, "missing table ghosts"),
        ([column("a", references=link("users", "nope"))], {}, "missing column users.nope"),
        ([column("a", references=link("posts", "user_id"))], {}, "isn't unique"),
        ([column("a", references=link("users", on_delete="set null"))], {}, "must be nullable"),
        ([column("a", "enum")], {}, "missing enum"),
        ([column("a", "unknown")], {}, "without a name"),
        ([column("a", default={"kind": "number"})], {}, "without a value"),
        ([], {"primaryKey": ["nope"]}, "primary key of posts"),
        ([], {"indexes": [{"columns": ["nope"], "unique": False}]}, "An index on posts"),
        ([], {"name": "users"}, "Two tables are named users"),
    ],
)
def test_finds_problems(columns, table, problem):
    assert any(problem in text for text in problems_with(*columns, **table))


def test_limit_holds_when_many_requests_arrive_together():
    def attempt(_):
        try:
            return bool(limits.reserve("1.2.3.4", 0.01))
        except limits.LimitReached:
            return False

    with ThreadPoolExecutor(20) as pool:
        assert sum(pool.map(attempt, range(20))) == 3


def test_ipv6_neighbours_count_as_one_visitor():
    def visitor(host):
        return limits.get_visitor(SimpleNamespace(client=SimpleNamespace(host=host)))

    assert visitor("2001:db8:1:2::1") == visitor("2001:db8:1:2:ffff::9")
    assert visitor("2001:db8:1:2::1") != visitor("2001:db8:1:3::1")
    assert visitor("1.2.3.4") != visitor("1.2.3.5")
    assert visitor("::ffff:1.2.3.4") == "1.2.3.4"


def test_openai_accepts_our_format():
    """OpenAI needs every field to be required, and doesn't support defaults."""

    def check(part):
        if isinstance(part, list):
            for item in part:
                check(item)
        if not isinstance(part, dict):
            return
        if part.get("type") == "object":
            assert part["additionalProperties"] is False
            assert set(part["required"]) == set(part["properties"])
            for item in part["properties"].values():
                assert "default" not in item
        assert not {"oneOf", "allOf"} & part.keys()
        for item in part.values():
            check(item)

    check(to_strict_json_schema(ChatResponse))

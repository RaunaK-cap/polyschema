"""The database schema as JSON. It must match lib/schema/types.ts in the frontend."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

Name = Annotated[str, Field(min_length=1, max_length=100)]

ColumnKind = Literal[
    "text", "varchar", "char", "uuid", "smallint", "integer", "bigint", "real",
    "double", "decimal", "boolean", "timestamp", "timestamptz", "date", "time",
    "json", "jsonb", "bytes", "enum", "unknown",
]
DefaultKind = Literal[
    "now", "autoincrement", "db-uuid", "app-uuid", "app-cuid",
    "string", "number", "boolean", "expression",
]
Action = Literal["cascade", "restrict", "set null", "set default", "no action"]


class CamelModel(BaseModel):
    """Lets Python use primary_key while the JSON uses primaryKey."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class ColumnType(CamelModel):
    kind: ColumnKind
    args: list[int] = Field(max_length=2, description="Length, or precision and scale.")
    array: bool
    name: Name | None = Field(
        default=None,
        description="The enum's name, or the original type when kind is unknown.",
    )


class ColumnDefault(CamelModel):
    kind: DefaultKind
    value: str | None = Field(
        default=None,
        max_length=1000,
        description="Only for string, number, boolean and expression.",
    )


class Reference(CamelModel):
    table: Name
    column: Name
    on_delete: Action
    on_update: Action


class Column(CamelModel):
    name: Name
    type: ColumnType
    nullable: bool
    unique: bool
    default: ColumnDefault | None = None
    updated_at: bool | None = Field(
        default=None, description="True if it is set to the current time on every update."
    )
    references: Reference | None = None


class Index(CamelModel):
    name: Name | None = None
    columns: list[Name] = Field(min_length=1, max_length=32)
    unique: bool


class Table(CamelModel):
    name: Name
    columns: list[Column] = Field(min_length=1, max_length=200)
    primary_key: list[Name] = Field(max_length=32)
    indexes: list[Index] = Field(max_length=50)


class EnumType(CamelModel):
    name: Name
    values: list[Name] = Field(min_length=1, max_length=200)


class Schema(CamelModel):
    source: Name = Field(description="What the user sent, such as Prisma, Django or Description.")
    tables: list[Table] = Field(max_length=100)
    enums: list[EnumType] = Field(max_length=100)


class Note(CamelModel):
    level: Literal["good", "warning", "manual"]
    title: str = Field(max_length=200)
    detail: str = Field(max_length=1000)
    table: Name | None = Field(default=None, description="The table this note is about.")

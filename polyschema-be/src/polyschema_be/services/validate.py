from polyschema_be.models.schema import Column, Schema, Table


def find_problems(schema: Schema) -> list[str]:
    """Finds mistakes that Pydantic can't see, such as a link to a missing table."""
    problems = []
    tables = {table.name: table for table in schema.tables}
    enums = {enum.name for enum in schema.enums}

    if not schema.tables:
        problems.append("The schema has no tables.")
    problems += [f"Two tables are named {name}." for name in repeated(schema.tables)]
    problems += [f"Two enums are named {name}." for name in repeated(schema.enums)]

    for table in schema.tables:
        problems += check_table(table)
        for column in table.columns:
            where = f"{table.name}.{column.name}"
            problems += check_column(column, where, tables, enums)
    return problems


def check_table(table: Table) -> list[str]:
    names = {column.name for column in table.columns}
    problems = [f"{table.name} has two columns named {name}." for name in repeated(table.columns)]

    for name in table.primary_key:
        if name not in names:
            problems.append(f"The primary key of {table.name} uses missing column {name}.")
    for index in table.indexes:
        for name in index.columns:
            if name not in names:
                problems.append(f"An index on {table.name} uses missing column {name}.")
    return problems


def check_column(
    column: Column, where: str, tables: dict[str, Table], enums: set[str]
) -> list[str]:
    problems = []
    if column.type.kind == "enum" and column.type.name not in enums:
        problems.append(f"{where} uses missing enum {column.type.name}.")
    if column.type.kind == "unknown" and not column.type.name:
        problems.append(f"{where} has an unknown type without a name.")

    default = column.default
    if default and default.value is None:
        if default.kind in ("string", "number", "boolean", "expression"):
            problems.append(f"{where} has a {default.kind} default without a value.")

    link = column.references
    if link is None:
        return problems

    parent = tables.get(link.table)
    if parent is None:
        problems.append(f"{where} points to missing table {link.table}.")
    elif link.column not in {item.name for item in parent.columns}:
        problems.append(f"{where} points to missing column {link.table}.{link.column}.")
    elif not is_unique(parent, link.column):
        problems.append(
            f"{where} points to {link.table}.{link.column}, which isn't unique."
        )
    if link.on_delete == "set null" and not column.nullable:
        problems.append(f"{where} uses set null, so it must be nullable.")
    return problems


def is_unique(table: Table, name: str) -> bool:
    return (
        table.primary_key == [name]
        or any(column.name == name and column.unique for column in table.columns)
        or any(index.unique and index.columns == [name] for index in table.indexes)
    )


def repeated(items) -> list[str]:
    """Returns each name that appears more than once."""
    names = [item.name for item in items]
    return sorted({name for name in names if names.count(name) > 1})

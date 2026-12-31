FROM ghcr.io/astral-sh/uv:python3.15-trixie-slim

WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_NO_DEV=1

# Packages change less often than our code, so they get their own cached step.
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-install-project

COPY README.md ./
COPY src ./src
RUN uv sync --locked --no-editable

# The host tells us the port.
CMD exec .venv/bin/uvicorn polyschema_be.main:app --host 0.0.0.0 --port ${PORT:-8000}

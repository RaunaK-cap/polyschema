# Polyschema backend

```bash
uv sync
cp .env.example .env      # then add your OpenAI key
uv run fastapi dev src/polyschema_be/main.py
```

Open http://localhost:8000/docs to try the endpoints. Run the tests with `uv run pytest`.

To learn how it works, read [NOTES.md](NOTES.md).

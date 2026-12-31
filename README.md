# Polyschema

Describe an app or paste a database schema, and see it as a diagram and as code
for ten ORMs and databases.

| Folder | What it is |
|---|---|
| `polyschema-fe` | The website: chat, canvas and code generation (Next.js) |
| `polyschema-be` | The API: checks, limits and the AI (FastAPI) |

To put it online, read [DEPLOY.md](DEPLOY.md).

## Run it

The first time:

```bash
cp polyschema-be/.env.example polyschema-be/.env   # then add your OpenAI key
(cd polyschema-be && uv sync)
(cd polyschema-fe && bun install)
```

Then start both with one command, and open http://localhost:3000.

```bash
./dev.sh
```

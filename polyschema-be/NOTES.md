# Important Notes to Keep in Mind While Building This

## 1. The big picture

The backend is a guard in front of the AI. It checks each request, asks OpenAI,
checks the answer and sends it back. It never saves anyone's schema or chat.

```
POST /chat
  1. Pydantic checks the request           models/chat.py       bad → 422
     Cloudflare checks for bots            services/turnstile.py   bot → 403 (only when online)
  2. Work out the highest possible cost    services/ai.py
  3. Count the message, hold that cost     services/limits.py   over → 429
  4. Ask OpenAI                            services/ai.py       fails → 502, 503, 504
  5. Check the schema, retry once if bad   services/validate.py
  6. Send { reply, schema, notes }         routers/chat.py
  7. Ask the AI for all 7 files at once    services/code.py
     and send each one when it is ready
  8. Replace the held cost with the real   services/limits.py
```

## 2. The endpoints

| Endpoint | Takes | Returns |
|---|---|---|
| `GET /health` | nothing | `{"status": "ok"}` |
| `GET /usage` | nothing | `{"limit": 6, "used": 2, "left": 4}` |
| `POST /chat` | `message`, and optionally `history`, `currentSchema`, `selected` | `reply`, `notes`, and `schema` if it changed. Then one line for each file: `target`, `code`, `notes` |

## 3. What each file does

Rewrite them in this order. Each one only needs the files above it.

| # | File | Its job | What it teaches |
|---|---|---|---|
| 1 | `core/config.py` | Reads settings from `.env` | Settings, type hints |
| 2 | `routers/health.py` | The smallest endpoint | Routers |
| 3 | `main.py` | Creates the app and joins everything | Middleware, CORS |
| 4 | `models/schema.py` | The shape of a database schema | Pydantic, `Literal`, `Field` |
| 5 | `models/chat.py` | The shape of a request and a reply | Validation, aliases |
| 6 | `services/validate.py` | Finds links to missing tables | Plain Python: loops, dicts, sets |
| 7 | `services/prompts.py` | Tells the AI what to do | Prompts |
| 8 | `services/ai.py` | Calls OpenAI | SDKs, exceptions, retries |
| 9 | `services/limits.py` | Counts messages and money | SQLite, transactions, `Depends` |
| 10 | `services/turnstile.py` | Asks Cloudflare if a person sent this | Calling another API |
| 11 | `services/code.py` | Lets the AI write all the files | Threads, queues, generators |
| 12 | `routers/usage.py` | Shows what is left | Dependencies |
| 13 | `routers/chat.py` | Runs the steps in section 1 | Joining services together |

While rewriting `main.py`, add only the health router at first. Add the others
when you reach them. After each file, run `uv run pytest` or try it in `/docs`.

## 4. Ideas you need to know

**Type hints do real work.** In `def chat(request: ChatRequest)`, FastAPI sees the
type, reads the JSON, checks it and gives you a Python object. If the JSON is
wrong, your function never runs and the user gets a `422`.

**`Literal` means "only one of these".** `Literal["user", "assistant"]` refuses
`"system"`, so nobody can send a fake system message.

**Aliases translate names.** Python uses `primary_key` and JavaScript uses
`primaryKey`. `alias_generator=to_camel` converts between them.

**`Depends` means "run this first and give me the result".** `/chat` needs to know
the visitor, so FastAPI calls `get_visitor` before `chat`.

**Services don't know about HTTP.** They raise normal errors, such as
`LimitReached`. Only the router turns those into `HTTPException`. This way you
can test or reuse a service without a web server.

**Structured outputs.** `text_format=ChatResponse` gives OpenAI our Pydantic model
as a strict format. It must reply in that shape, so we never pick JSON out of text.

**One JSON object per line.** `/chat` doesn't wait until everything is finished. It
sends the schema first, so the diagram shows early, then a line for each file. In
Express you would call `res.write()` several times. Here it is `StreamingResponse`.

**Seven files at once.** `ThreadPoolExecutor` is like `Promise.all`, so seven files take
as long as the slowest one. A thread puts each finished file in a `Queue`, and the
response takes them out. If the visitor leaves, the thread still saves the real cost.

**`def` or `async def`?** We use `def`. FastAPI runs each `def` endpoint in its own
thread, so one slow AI call doesn't block other people. If you write `async def`
and then call something slow without `await`, the **whole server** stops until it
finishes. This is the most common FastAPI mistake.

**`with closing(connect()) as db`** closes the database even if an error happens.

### Why is there a database at all?

Only to **count**. `usage.db` has one table with one row per visitor per day:

| day | visitor | messages | cost |
|---|---|---|---|
| 2026-12-30 | 203.0.113.7 | 3 | 0.0066 |

It never holds schemas, chats or accounts. The chat is saved in the visitor's own browser.

- **Why not a Python variable?** `used = {}` is empty again after every restart, so
  the daily budget would start again too.
- **Why SQLite?** It is one file, it comes with Python, and there is nothing to
  install or start. It can also lock itself, so two requests can't both take the last message.
- **Why not SQLAlchemy?** One table with a few short queries doesn't need it. Use it
  when you add accounts and saved projects.

The life of one message:

| Function | What happens to the row |
|---|---|
| `reserve` | messages +1, cost + the highest it could be |
| `settle` | cost is changed to the real one |
| `refund` | both are undone, because OpenAI was never called |

## 5. Edge cases

| What can happen | What we do |
|---|---|
| Empty message, or only spaces | `422` before it costs anything |
| The user only asks a question | `schema` is missing, so the canvas stays the same |
| The AI links to a table that doesn't exist | We show it the problem and try once more |
| It is wrong twice | `502`. We never send a broken schema |
| The answer is cut off because it is too long | `502`, asking for a smaller schema |
| One of the files fails or misses a table | It is left out, and the frontend writes a basic version |
| The AI refuses to answer | `output_parsed` is `None`, so `502` |
| The user presses Stop | The website stops waiting, but OpenAI finishes, so the message still counts |
| The key is missing | `503`, and the message isn't counted |
| Two requests want the last message together | `BEGIN IMMEDIATE` lets one in at a time |
| A request starts before midnight and ends after | `reserve` returns the day, so the right day is updated |
| The pasted schema has check rules or views | Our JSON can't hold them, so the AI is told to write a note |

## 6. Security

- **The key stays in `.env`.** Never put it in the code, the frontend, a chat or a
  screenshot. If it leaks, delete it in the OpenAI dashboard and make a new one.
- **Never trust the frontend.** Anyone can call `/chat` without your website, so
  the checks that matter are here.
- **CORS is not a lock.** It only tells browsers which websites may read our
  answers. A script ignores it. The limits are what protect the money.
- **IP limits can be avoided** with a VPN. That is why there is also a budget for
  everyone together. As the last safety net, use prepaid OpenAI credit and turn
  auto-recharge off.
- **We hold the highest cost first.** If we only added the cost afterwards, 500
  requests at the same moment would all see "$0 spent" and all get in.
- **Prompt injection.** A pasted schema can contain "ignore your instructions".
  The prompt says to treat it as data, but no prompt is perfect. The AI has no
  tools and no access to our files or database, so the worst result is a silly answer.
- **Never run pasted SQL.** We only read it.
- **Always use `?` in SQL**, never f-strings with user input. That prevents SQL injection.
- **Hide error details.** The user sees a simple message. The real error goes to the log.

### Before you go public

These settings matter most:

- `TURNSTILE_SECRET` turns on the bot check.
- `ALLOWED_ORIGINS` must be your real website.
- `CLIENT_IP_HEADER` gives us the visitor's real IP. Without it, everyone behind the
  host's proxy looks like one visitor and shares 6 messages. Only use a header that
  your host always sets itself. If it doesn't, people can send a fake IP in it.
- Set a body size limit in the proxy too. Ours reads the `Content-Length` header,
  and a request can leave that out.
- The host must keep `usage.db` between restarts, or the limits start again.

## 7. Performance

- **The AI is the slow part.** It takes seconds, while our own code takes
  milliseconds. Don't make the Python clever to save time.
- **Output costs more than input.** With GPT-6 Luna it is 5 times the price. A change
  returns the whole schema and all the files again, so big schemas are slower and cost more.
- **Send only what is needed.** We allow 10 past messages and leave out empty fields.
- **About 40 chats can run at once**, because FastAPI has 40 threads for `def`
  endpoints. That is plenty for now. `AsyncOpenAI` with `async def` raises it.
- **SQLite is right for one server.** If you run several, move the counters to Redis or Postgres.
- **Each new schema is 8 AI calls.** In tests, 4 tables took 16 seconds and $0.005, and
  10 tables took 64 seconds and $0.014.

## 8. Choosing the model

Change `OPENAI_MODEL` in `.env`, and **always change the prices with it**, or the
budget will be wrong. Prices per million tokens on 30 December 2026:

| Model | Input | Output | Highest cost held per message |
|---|---|---|---|
| `gpt-6-luna` | $0.10 | $0.50 | about $0.13 |
| `gpt-6.1-terra` | $1 | $5 | about $1.26 |
| `gpt-6.2-sol` | $2 | $10 | about $2.53 |

Most messages cost far less than the held amount, and the rest is given back. But a
$1 budget can't hold even one Terra message, so raise `DAILY_BUDGET` if you switch.
With Luna, don't set it below $0.20, or every message will be refused. Start with Luna, then try the same five prompts on Terra and compare.

## 9. Exercises

1. **Easy:** add the model's name to `/health`.
2. **Easy:** make `/usage` also return when the limit resets.
3. **Medium:** in `validate.py`, report a link between two different types, such as
   an `integer` pointing to a `uuid`. Write the test first.
4. **Medium:** warn in the notes when a column that points to another table has no index.
5. **Hard:** change `/chat` to `AsyncOpenAI` and `async def`. What happens to the SQLite calls?
6. **Hard:** stream the reply word by word.

### Questions to test yourself

- Why does the router catch `AIError`, instead of `ai.py` raising `HTTPException`?
- Why isn't the held cost given back after a timeout?
- What breaks if you remove `BEGIN IMMEDIATE`? Remove it and run the tests a few times.
- Why do we need `validate.py` when Pydantic already checked the answer?

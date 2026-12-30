from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from polyschema_be.core.config import settings
from polyschema_be.routers import chat, health, usage

app = FastAPI(title="Polyschema")


@app.middleware("http")
async def refuse_large_bodies(request: Request, call_next):
    """Stops a huge request before we spend time reading it."""
    size = int(request.headers.get("content-length", 0))
    if size > settings.max_body_bytes:
        return JSONResponse({"detail": "That message is too large."}, status_code=413)
    return await call_next(request)


# The browser only lets these websites read our answers.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

app.include_router(health.router)
app.include_router(usage.router)
app.include_router(chat.router)

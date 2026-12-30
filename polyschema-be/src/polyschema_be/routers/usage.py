from fastapi import APIRouter

from polyschema_be.models.chat import Usage
from polyschema_be.services import limits

router = APIRouter()


@router.get("/usage")
def usage(visitor: limits.Visitor) -> Usage:
    return limits.get_usage(visitor)

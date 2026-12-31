import logging

import httpx2

from polyschema_be.core.config import settings

logger = logging.getLogger(__name__)

VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"


class NotHuman(Exception):
    """The message is safe to show to the user."""


def check_human(token: str | None) -> None:
    """Asks Cloudflare if the token is real. Does nothing until a secret is set."""
    secret = settings.turnstile_secret.get_secret_value()
    if not secret:
        return

    passed = False
    if token:
        try:
            response = httpx2.post(
                VERIFY_URL, json={"secret": secret, "response": token}, timeout=10
            )
            result = response.json()
            passed = result["success"]
            if not passed:
                logger.warning("Turnstile refused a token: %s", result.get("error-codes"))
        except (httpx2.HTTPError, ValueError, KeyError):
            logger.exception("Turnstile failed")

    if not passed:
        raise NotHuman("I couldn't check that you're human. Reload the page and try again.")

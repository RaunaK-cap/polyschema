from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Each field is read from .env, for example OPENAI_API_KEY."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    openai_api_key: SecretStr = SecretStr("")
    openai_model: str = "gpt-6-luna"
    openai_timeout: float = 180
    max_output_tokens: int = 32_000

    # Dollars per one million tokens.
    input_price: float = 0.10
    output_price: float = 0.50

    # Limits for one day.
    daily_budget: float = 1.00
    messages_per_visitor: int = 10

    database_path: str = "usage.db"
    allowed_origins: list[str] = ["http://localhost:3000"]
    max_body_bytes: int = 1_000_000


settings = Settings()

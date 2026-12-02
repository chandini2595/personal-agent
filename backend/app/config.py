from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(exist_ok=True)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Perplexity
    perplexity_api_key: str = ""
    perplexity_model: str = "sonar"

    # Gmail via App Password (IMAP + SMTP)
    gmail_address: str = ""
    gmail_app_password: str = ""

    # User profile (used when drafting cold emails)
    user_name: str = "Me"
    user_headline: str = ""
    user_linkedin: str = ""
    user_resume_summary: str = ""

    # Job watcher
    job_keywords: str = "software engineer"
    job_locations: str = ""
    alert_email_to: str = ""
    job_poll_minutes: int = 20
    # Max age (in days) of a posting we'll consider. 1 = today only, 0 = unlimited.
    job_max_age_days: int = 1

    # Paths
    db_path: str = str(DATA_DIR / "agent.db")
    gmail_credentials_path: str = str(BASE_DIR / "credentials.json")
    gmail_token_path: str = str(BASE_DIR / "token.json")

    @property
    def keyword_list(self) -> list[str]:
        return [k.strip().lower() for k in self.job_keywords.split(",") if k.strip()]

    @property
    def location_list(self) -> list[str]:
        return [l.strip().lower() for l in self.job_locations.split(",") if l.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

"""Perplexity chat completions wrapper (OpenAI-compatible)."""
from __future__ import annotations

import json
from typing import Any

import httpx

from ..config import get_settings


PPLX_URL = "https://api.perplexity.ai/chat/completions"


def _headers() -> dict[str, str]:
    settings = get_settings()
    if not settings.perplexity_api_key:
        raise RuntimeError(
            "PERPLEXITY_API_KEY is not set. Add it to backend/.env"
        )
    return {
        "Authorization": f"Bearer {settings.perplexity_api_key}",
        "Content-Type": "application/json",
    }


def complete(
    system: str,
    user: str,
    *,
    max_tokens: int = 2048,
    temperature: float = 0.4,
) -> str:
    """Return raw text completion from Perplexity."""
    settings = get_settings()
    payload = {
        "model": settings.perplexity_model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        "max_tokens": max_tokens,
        "temperature": temperature,
    }
    with httpx.Client(timeout=60.0) as c:
        r = c.post(PPLX_URL, headers=_headers(), json=payload)
        if r.status_code >= 400:
            raise RuntimeError(f"Perplexity error {r.status_code}: {r.text}")
        data = r.json()
    try:
        return data["choices"][0]["message"]["content"].strip()
    except (KeyError, IndexError) as e:
        raise RuntimeError(f"Unexpected Perplexity response: {data}") from e


def complete_json(
    system: str,
    user: str,
    *,
    max_tokens: int = 4096,
    temperature: float = 0.2,
) -> Any:
    """Ask the model for JSON and parse it. Tolerates ```json fences."""
    # Nudge: remind the model we want pure JSON.
    system_json = (
        system
        + "\n\nIMPORTANT: respond with ONLY valid JSON. No prose, no "
        "markdown fences, no commentary before or after the JSON."
    )
    text = complete(
        system_json, user, max_tokens=max_tokens, temperature=temperature
    )
    cleaned = text.strip()

    # Strip ``` fences if present.
    if cleaned.startswith("```"):
        cleaned = cleaned.split("\n", 1)[1] if "\n" in cleaned else cleaned
        if cleaned.endswith("```"):
            cleaned = cleaned[:-3]
        if cleaned.lstrip().startswith("json"):
            cleaned = cleaned.lstrip()[4:]

    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        # Salvage: find first { or [ and try parsing from there.
        for ch in ("{", "["):
            idx = cleaned.find(ch)
            if idx != -1:
                try:
                    return json.loads(cleaned[idx:])
                except json.JSONDecodeError:
                    continue
        raise RuntimeError(f"LLM did not return valid JSON. Got:\n{text}")

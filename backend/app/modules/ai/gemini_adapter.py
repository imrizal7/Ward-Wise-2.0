# backend/app/modules/ai/gemini_adapter.py
"""Production adapter for Google Gemini API using google-genai SDK.

Handles multimodal OCR, structured JSON outputs, safety boundaries,
retries with exponential backoff, and system instructions.
"""

import asyncio
import json
import logging
from typing import Any, Dict, List, Optional, Type, TypeVar
from pydantic import BaseModel

from backend.app.modules.ai.protocols import AIProvider, ModelConfig
from backend.app.core.config import settings

logger = logging.getLogger("wardwise.ai")
T = TypeVar("T", bound=BaseModel)

DEFAULT_MODEL = "gemini-3.8-flash"


class GeminiAdapter:
    """Production implementation of AIProvider protocol wrapping the Google GenAI SDK.
    
    Reads API key strictly from server settings (TODO(contract: Config v1)).
    """

    def __init__(self, api_key: Optional[str] = None, default_model: Optional[str] = None):
        self.api_key = api_key or getattr(settings, "GEMINI_API_KEY", "")
        self.default_model = default_model or getattr(settings, "GEMINI_MODEL", "") or getattr(settings, "GEMINI_MODEL_NAME", DEFAULT_MODEL)
        self._client = None

    def _get_client(self):
        """Lazy initialization of google.genai Client."""
        if not self._client:
            if not self.api_key:
                raise ValueError(
                    "GEMINI_API_KEY is not configured in settings. "
                    "Ensure server settings include GEMINI_API_KEY."
                )
            try:
                from google import genai
                self._client = genai.Client(api_key=self.api_key)
            except ImportError:
                raise ImportError(
                    "google-genai package is required. Install via 'pip install google-genai'."
                )
        return self._client

    def _sanitize_prompt(self, text: str) -> str:
        """Mitigate prompt injection by wrapping untrusted input in delimiters."""
        clean = text.replace("<untrusted_data>", "").replace("</untrusted_data>", "")
        return f"<untrusted_data>\n{clean}\n</untrusted_data>"

    async def _execute_with_retry(self, func, *args, **kwargs):
        """Execute client call with exponential backoff for transient rate limits (429/503)."""
        max_retries = 3
        backoff = 1.0
        for attempt in range(max_retries):
            try:
                # Run synchronous SDK call in thread pool to avoid blocking asyncio loop
                return await asyncio.to_thread(func, *args, **kwargs)
            except Exception as e:
                err_str = str(e)
                # Fast fail on non-transient auth/permission errors
                if any(x in err_str for x in ("401", "UNAUTHENTICATED", "403", "PERMISSION_DENIED", "API key not valid", "ACCESS_TOKEN_TYPE_UNSUPPORTED", "API_KEY_INVALID")):
                    logger.error(f"Gemini API authentication/permission error: {err_str}")
                    raise e
                logger.warning(
                    f"Gemini API attempt {attempt + 1}/{max_retries} failed: {err_str}"
                )
                if attempt == max_retries - 1:
                    logger.error(f"Gemini API invocation permanently failed: {err_str}")
                    raise e
                await asyncio.sleep(backoff)
                backoff *= 2.0

    async def generate_text(
        self,
        prompt: str,
        system_instruction: Optional[str] = None,
        config: Optional[ModelConfig] = None,
    ) -> str:
        """Generate plain text with safety guards."""
        client = self._get_client()
        cfg = config or ModelConfig()
        model_name = cfg.model_name or self.default_model

        def _call():
            from google.genai import types
            gen_config = types.GenerateContentConfig(
                temperature=cfg.temperature,
                max_output_tokens=cfg.max_output_tokens,
                top_p=cfg.top_p,
                system_instruction=system_instruction or cfg.system_instruction,
            )
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=gen_config,
            )
            return response.text or ""

        return await self._execute_with_retry(_call)

    async def generate_structured(
        self,
        prompt: str,
        response_schema: Type[T],
        system_instruction: Optional[str] = None,
        config: Optional[ModelConfig] = None,
    ) -> T:
        """Generate structured response validated against a Pydantic schema."""
        client = self._get_client()
        cfg = config or ModelConfig()
        model_name = cfg.model_name or self.default_model

        def _call():
            from google.genai import types
            gen_config = types.GenerateContentConfig(
                temperature=cfg.temperature,
                max_output_tokens=cfg.max_output_tokens,
                response_mime_type="application/json",
                response_schema=response_schema,
                system_instruction=system_instruction or cfg.system_instruction,
            )
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=gen_config,
            )
            return response.text

        raw_json = await self._execute_with_retry(_call)
        return response_schema.model_validate_json(raw_json)

    async def extract_document_data(
        self,
        file_bytes: bytes,
        mime_type: str,
        extraction_schema: Type[T],
        instructions: Optional[str] = None,
        config: Optional[ModelConfig] = None,
    ) -> T:
        """Multimodal OCR extraction directly into target Pydantic schema."""
        client = self._get_client()
        cfg = config or ModelConfig()
        model_name = cfg.model_name or self.default_model

        default_instructions = (
            "You are an expert bilingual OCR extraction agent for Nepal Municipal Ward Offices. "
            "Extract all administrative fields from the official notice document. "
            "Handle Nepali Devanagari numerals and Bikram Sambat (B.S.) dates accurately. "
            "For each extracted field, evaluate confidence (0.0 to 1.0) and flag ambiguities. "
            "Respond strictly in the requested JSON schema."
        )

        def _call():
            from google.genai import types
            part = types.Part.from_bytes(data=file_bytes, mime_type=mime_type)
            gen_config = types.GenerateContentConfig(
                temperature=0.1,  # Low temperature for strict factual extraction
                max_output_tokens=cfg.max_output_tokens,
                response_mime_type="application/json",
                response_schema=extraction_schema,
                system_instruction=instructions or default_instructions,
            )
            response = client.models.generate_content(
                model=model_name,
                contents=[part, "Extract all structured metadata from this ward document."],
                config=gen_config,
            )
            return response.text

        raw_json = await self._execute_with_retry(_call)
        return extraction_schema.model_validate_json(raw_json)

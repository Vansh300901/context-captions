from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration for ContextCaptions backend."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    whisper_model: str = "base.en"
    sed_model_id: str = "MIT/ast-finetuned-audioset-10-10-0.4593"
    ser_model_id: str = "superb/wav2vec2-base-superb-er"
    sed_lora_path: str | None = None
    asr_lora_path: str | None = None
    device: str = "auto"  # "auto" | "cuda" | "mps" | "cpu"
    sample_rate: int = 16000
    hazard_threshold: float = 0.25
    attention_threshold: float = 0.28
    ambient_threshold: float = 0.30
    enable_sed: bool = True
    enable_ser: bool = True
    mock_models: bool = False
    cpu_threads: int = 4


settings = Settings()

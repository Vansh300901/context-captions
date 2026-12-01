from dataclasses import dataclass
from app.schemas import SoundEventPayload, TierName
from app.taxonomy import SoundMapping


@dataclass
class _TrackedEvent:
    canonical_key: str
    raw_label: str
    display_name: str
    tier: TierName
    icon: str
    confidence: float
    first_seen_ms: int
    last_seen_ms: int


class SoundEventDebouncer:
    """Aggregates, deduplicates, and expires sound events over sliding windows."""

    DEFAULT_TTL_MS: dict[TierName, int] = {
        "hazard": 4500,
        "attention": 4000,
        "ambient": 5000,
    }

    def __init__(self, ttl_ms: dict[TierName, int] | None = None) -> None:
        self._ttl_ms = ttl_ms or dict(self.DEFAULT_TTL_MS)
        self._active: dict[str, _TrackedEvent] = {}

    def reset(self) -> None:
        self._active.clear()

    def update(
        self,
        detections: list[tuple[str, SoundMapping, float]],
        now_ms: int,
    ) -> dict[TierName, list[SoundEventPayload]]:
        """Ingest new detections at `now_ms`, expire stale ones, and return grouped payloads."""
        # Deduplicate within the same inference frame by canonical_key (keep highest confidence)
        frame_best: dict[str, tuple[str, SoundMapping, float]] = {}
        for raw_label, mapping, conf in detections:
            prev = frame_best.get(mapping.canonical_key)
            if prev is None or conf > prev[2]:
                frame_best[mapping.canonical_key] = (raw_label, mapping, conf)

        for key, (raw_label, mapping, conf) in frame_best.items():
            existing = self._active.get(key)
            if existing is None:
                self._active[key] = _TrackedEvent(
                    canonical_key=key,
                    raw_label=raw_label,
                    display_name=mapping.display_name,
                    tier=mapping.tier,
                    icon=mapping.icon,
                    confidence=conf,
                    first_seen_ms=now_ms,
                    last_seen_ms=now_ms,
                )
            else:
                existing.last_seen_ms = now_ms
                existing.confidence = max(existing.confidence * 0.6 + conf * 0.4, conf)
                if conf > existing.confidence:
                    existing.raw_label = raw_label
                    existing.display_name = mapping.display_name

        # Prune expired events
        expired_keys = [
            key
            for key, ev in self._active.items()
            if (now_ms - ev.last_seen_ms) > self._ttl_ms[ev.tier]
        ]
        for key in expired_keys:
            del self._active[key]

        grouped: dict[TierName, list[SoundEventPayload]] = {
            "hazard": [],
            "attention": [],
            "ambient": [],
        }

        for ev in self._active.values():
            duration_s = round(max(0.5, (ev.last_seen_ms - ev.first_seen_ms) / 1000.0), 1)
            grouped[ev.tier].append(
                SoundEventPayload(
                    id=ev.canonical_key,
                    label=ev.raw_label,
                    display_name=ev.display_name,
                    tier=ev.tier,
                    icon=ev.icon,
                    confidence=round(ev.confidence, 3),
                    duration_s=duration_s,
                    active=True,
                    last_seen_ms=ev.last_seen_ms,
                )
            )

        for tier in grouped:
            grouped[tier].sort(key=lambda item: item.confidence, reverse=True)

        return grouped

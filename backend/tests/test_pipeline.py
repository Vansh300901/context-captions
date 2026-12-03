import json
import os
import numpy as np
from fastapi.testclient import TestClient

os.environ["MOCK_MODELS"] = "1"

from app.audio_utils import (  # noqa: E402
    SimpleSpeakerTracker,
    analyze_prosody,
    compute_rms_db,
    is_speech_frame,
    pcm16_bytes_to_float32,
)
from app.config import settings  # noqa: E402
from app.debouncer import SoundEventDebouncer  # noqa: E402
from app.main import app  # noqa: E402
from app.pipeline import _clean_asr_text  # noqa: E402
from app.taxonomy import map_audioset_label  # noqa: E402


def test_taxonomy_tiers_and_speech_suppression():
    assert map_audioset_label("Speech") is None
    assert map_audioset_label("Male speech, man speaking") is None

    alarm = map_audioset_label("Fire alarm")
    assert alarm is not None
    assert alarm.tier == "hazard"
    assert alarm.canonical_key == "fire_alarm"

    doorbell = map_audioset_label("Doorbell")
    assert doorbell is not None
    assert doorbell.tier == "attention"

    jazz = map_audioset_label("Jazz music")
    assert jazz is not None
    assert jazz.tier == "ambient"
    assert jazz.canonical_key == "music"

    babble = map_audioset_label("Hubbub, speech noise, speech babble")
    assert babble is not None
    assert babble.is_overlap_cue is True


def test_debouncer_aggregates_and_expires():
    debouncer = SoundEventDebouncer(ttl_ms={"hazard": 2000, "attention": 2000, "ambient": 2000})
    siren1 = map_audioset_label("Siren")
    siren2 = map_audioset_label("Police car (siren)")
    assert siren1 and siren2

    grouped = debouncer.update([("Siren", siren1, 0.72), ("Police car (siren)", siren2, 0.88)], 1000)
    assert len(grouped["hazard"]) == 1
    assert grouped["hazard"][0].confidence == 0.88

    grouped2 = debouncer.update([("Siren", siren1, 0.81)], 2500)
    assert grouped2["hazard"][0].duration_s == 1.5

    # Expired after 2000ms TTL
    grouped3 = debouncer.update([], 5000)
    assert grouped3["hazard"] == []


def test_debouncer_fast_clear_on_consecutive_misses_and_clean_asr():
    debouncer = SoundEventDebouncer(
        ttl_ms={"hazard": 5000, "attention": 5000, "ambient": 5000},
        max_missed={"hazard": 2, "attention": 2, "ambient": 2},
    )
    doorbell = map_audioset_label("Doorbell")
    assert doorbell is not None

    grouped1 = debouncer.update([("Doorbell", doorbell, 0.85)], 1000)
    assert len(grouped1["attention"]) == 1

    # First empty frame keeps event active (1 miss)
    grouped2 = debouncer.update([], 1350)
    assert len(grouped2["attention"]) == 1

    # Second consecutive empty frame clears immediately even before TTL
    grouped3 = debouncer.update([], 1700)
    assert grouped3["attention"] == []
    assert not debouncer.has_active()

    # Hallucination filter suppresses quiet phantom phrase but keeps genuine speech
    assert _clean_asr_text("Thank you.", -50.0) == ""
    assert _clean_asr_text("[BLANK_AUDIO]", -20.0) == ""
    assert _clean_asr_text("Thank you for calling.", -22.0) == "Thank you for calling."


def test_audio_utils_prosody_and_speaker_tracker():
    sr = 16000
    t = np.linspace(0, 1.0, sr, endpoint=False, dtype=np.float32)
    speech_like = 0.2 * np.sin(2 * np.pi * 140 * t) + 0.1 * np.sin(2 * np.pi * 620 * t)
    assert is_speech_frame(speech_like, sr=sr)
    assert compute_rms_db(speech_like) > -30.0

    pcm_bytes = (speech_like * 32767.0).astype("<i2").tobytes()
    restored = pcm16_bytes_to_float32(pcm_bytes)
    assert np.allclose(speech_like, restored, atol=1e-3)

    tracker = SimpleSpeakerTracker(pause_threshold_ms=1000)
    p1 = analyze_prosody(speech_like, sr=sr)
    id1, lbl1 = tracker.assign_speaker(p1, 1000)
    assert (id1, lbl1) == ("spk_1", "Speaker 1")

    high_voice = 0.2 * np.sin(2 * np.pi * 260 * t) + 0.15 * np.sin(2 * np.pi * 2200 * t)
    p2 = analyze_prosody(high_voice, sr=sr)
    id2, lbl2 = tracker.assign_speaker(p2, 2800)
    assert id2 == "spk_2"
    assert lbl2 == "Speaker 2"


def test_health_demo_scenes_and_websocket_stream():
    settings.mock_models = True
    with TestClient(app) as client:
        resp = client.get("/health")
        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] in ("loading", "ready")

        scenes_resp = client.get("/api/demo-scenes")
        assert scenes_resp.status_code == 200
        scenes = scenes_resp.json()["scenes"]
        assert len(scenes) == 3

        wav_resp = client.get(scenes[0]["url"])
        assert wav_resp.status_code == 200
        assert wav_resp.content[:4] == b"RIFF"

        with client.websocket_connect("/ws/stream") as ws:
            status_msg = json.loads(ws.receive_text())
            assert status_msg["type"] == "status"

            # Trigger a test cue via WebSocket control message
            ws.send_text(json.dumps({"type": "test_cue", "cue": "fire_alarm"}))
            cue_msg = json.loads(ws.receive_text())
            assert cue_msg["type"] == "sound_events"
            assert len(cue_msg["hazards"]) == 1
            assert cue_msg["hazards"][0]["display_name"] == "Fire Alarm"

            # Stream 1.0s of 3100 Hz alarm tone PCM16 bytes -> mock SED should detect Fire Alarm
            sr = 16000
            t = np.linspace(0, 1.0, sr, endpoint=False, dtype=np.float32)
            tone = (0.4 * np.sin(2 * np.pi * 3100 * t) * 32767.0).astype("<i2").tobytes()
            ws.send_bytes(tone)

            received = []
            for _ in range(3):
                received.append(json.loads(ws.receive_text()))
                if any(m["type"] == "sound_events" and m["hazards"] for m in received):
                    break

            assert any(m["type"] == "sound_events" and m["hazards"] for m in received)

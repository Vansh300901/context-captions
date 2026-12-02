from dataclasses import dataclass
from typing import Literal

TierName = Literal["hazard", "attention", "ambient"]


@dataclass(frozen=True)
class SoundMapping:
    display_name: str
    tier: TierName
    icon: str
    canonical_key: str
    is_overlap_cue: bool = False


# Pure speech labels suppressed from the Sound Event Detection stream
IGNORED_SPEECH_LABELS: frozenset[str] = frozenset(
    {
        "Speech",
        "Male speech, man speaking",
        "Female speech, woman speaking",
        "Child speech, kid speaking",
        "Speech synthesizer",
        "Conversation",
        "Narration, monologue",
    }
)

# Exact AudioSet id2label mappings from MIT/ast-finetuned-audioset-10-10-0.4593
AUDIOSET_TAXONOMY: dict[str, SoundMapping] = {
    # Tier 1: Safety Hazards
    "Fire alarm": SoundMapping("Fire Alarm", "hazard", "flame", "fire_alarm"),
    "Smoke detector, smoke alarm": SoundMapping("Smoke Detector", "hazard", "flame", "fire_alarm"),
    "Siren": SoundMapping("Siren", "hazard", "siren", "siren"),
    "Police car (siren)": SoundMapping("Police Siren", "hazard", "siren", "siren"),
    "Ambulance (siren)": SoundMapping("Ambulance Siren", "hazard", "siren", "siren"),
    "Fire engine, fire truck (siren)": SoundMapping("Fire Truck Siren", "hazard", "siren", "siren"),
    "Civil defense siren": SoundMapping("Emergency Siren", "hazard", "siren", "siren"),
    "Emergency vehicle": SoundMapping("Emergency Vehicle", "hazard", "siren", "siren"),
    "Car alarm": SoundMapping("Car Alarm", "hazard", "car-alert", "car_alarm"),
    "Alarm": SoundMapping("Alarm", "hazard", "alarm", "alarm"),
    "Vehicle horn, car horn, honking": SoundMapping("Car Horn", "hazard", "horn", "horn"),
    "Air horn, truck horn": SoundMapping("Truck Horn", "hazard", "horn", "horn"),
    "Foghorn": SoundMapping("Foghorn", "hazard", "horn", "horn"),
    "Honk": SoundMapping("Horn / Honk", "hazard", "horn", "horn"),
    "Reversing beeps": SoundMapping("Reversing Beeps", "hazard", "alarm", "reversing_beeps"),
    "Screaming": SoundMapping("Screaming", "hazard", "alert", "screaming"),
    "Shout": SoundMapping("Shouting", "hazard", "alert", "shouting"),
    "Yell": SoundMapping("Yelling", "hazard", "alert", "shouting"),
    "Breaking": SoundMapping("Breaking Object", "hazard", "shatter", "breaking"),
    "Glass": SoundMapping("Glass Shatter", "hazard", "shatter", "breaking"),
    "Shatter": SoundMapping("Glass Shatter", "hazard", "shatter", "breaking"),
    "Smash, crash": SoundMapping("Crash / Smash", "hazard", "shatter", "crash"),
    "Bang": SoundMapping("Loud Bang", "hazard", "alert", "bang"),
    "Boom": SoundMapping("Loud Boom", "hazard", "alert", "bang"),
    "Explosion": SoundMapping("Explosion", "hazard", "alert", "explosion"),
    "Gunshot, gunfire": SoundMapping("Gunshot / Loud Bang", "hazard", "alert", "gunshot"),
    "Baby cry, infant cry": SoundMapping("Baby Crying", "hazard", "baby", "baby_cry"),
    "Fire": SoundMapping("Fire / Crackling", "hazard", "flame", "fire"),
    # Tier 1.5: Attention Cues
    "Doorbell": SoundMapping("Doorbell", "attention", "bell", "doorbell"),
    "Knock": SoundMapping("Door Knock", "attention", "door", "knock"),
    "Slam": SoundMapping("Door Slam", "attention", "door", "slam"),
    "Door": SoundMapping("Door Opening/Closing", "attention", "door", "door"),
    "Sliding door": SoundMapping("Sliding Door", "attention", "door", "door"),
    "Telephone bell ringing": SoundMapping("Phone Ringing", "attention", "phone", "phone_ring"),
    "Ringtone": SoundMapping("Phone Ringtone", "attention", "phone", "phone_ring"),
    "Telephone": SoundMapping("Telephone", "attention", "phone", "phone_ring"),
    "Alarm clock": SoundMapping("Alarm Clock", "attention", "clock", "alarm_clock"),
    "Buzzer": SoundMapping("Buzzer", "attention", "bell", "buzzer"),
    "Beep, bleep": SoundMapping("Beep / Alert Tone", "attention", "bell", "beep"),
    "Bell": SoundMapping("Bell", "attention", "bell", "bell"),
    "Chime": SoundMapping("Chime", "attention", "bell", "chime"),
    "Crying, sobbing": SoundMapping("Crying / Sobbing", "attention", "cry", "crying"),
    "Wail, moan": SoundMapping("Wailing / Moan", "attention", "cry", "crying"),
    # Tier 3: Ambient & Paralinguistic Context
    "Laughter": SoundMapping("Laughter", "ambient", "laugh", "laughter"),
    "Baby laughter": SoundMapping("Baby Laughing", "ambient", "laugh", "laughter"),
    "Belly laugh": SoundMapping("Laughter", "ambient", "laugh", "laughter"),
    "Giggle": SoundMapping("Giggling", "ambient", "laugh", "laughter"),
    "Snicker": SoundMapping("Laughter", "ambient", "laugh", "laughter"),
    "Chuckle, chortle": SoundMapping("Chuckling", "ambient", "laugh", "laughter"),
    "Applause": SoundMapping("Applause", "ambient", "clap", "applause"),
    "Clapping": SoundMapping("Clapping", "ambient", "clap", "applause"),
    "Cheering": SoundMapping("Cheering", "ambient", "cheer", "cheering"),
    "Crowd": SoundMapping("Crowd", "ambient", "users", "crowd"),
    "Music": SoundMapping("Music", "ambient", "music", "music"),
    "Musical instrument": SoundMapping("Music", "ambient", "music", "music"),
    "Background music": SoundMapping("Background Music", "ambient", "music", "music"),
    "Singing": SoundMapping("Singing", "ambient", "music", "singing"),
    "Male singing": SoundMapping("Singing", "ambient", "music", "singing"),
    "Female singing": SoundMapping("Singing", "ambient", "music", "singing"),
    "Piano": SoundMapping("Piano Music", "ambient", "music", "music"),
    "Electric piano": SoundMapping("Electric Piano", "ambient", "music", "music"),
    "Guitar": SoundMapping("Guitar Music", "ambient", "music", "music"),
    "Acoustic guitar": SoundMapping("Guitar Music", "ambient", "music", "music"),
    "Electric guitar": SoundMapping("Guitar Music", "ambient", "music", "music"),
    "Synthesizer": SoundMapping("Synthesizer Music", "ambient", "music", "music"),
    "Drum": SoundMapping("Drums", "ambient", "music", "music"),
    "Drum kit": SoundMapping("Drums", "ambient", "music", "music"),
    "Bark": SoundMapping("Dog Barking", "ambient", "dog", "bark"),
    "Cough": SoundMapping("Coughing", "ambient", "wind", "cough"),
    "Sneeze": SoundMapping("Sneezing", "ambient", "wind", "sneeze"),
    "Sigh": SoundMapping("Sigh", "ambient", "wind", "sigh"),
    "Gasp": SoundMapping("Gasp", "ambient", "alert-soft", "gasp"),
    "Whispering": SoundMapping("Whispering", "ambient", "whisper", "whisper"),
    "Walk, footsteps": SoundMapping("Footsteps", "ambient", "footprints", "footsteps"),
    "Thunder": SoundMapping("Thunder", "ambient", "cloud-lightning", "thunder"),
    "Thunderstorm": SoundMapping("Thunderstorm", "ambient", "cloud-lightning", "thunder"),
    "Hubbub, speech noise, speech babble": SoundMapping(
        "Overlapping Voices",
        "ambient",
        "users",
        "overlap_speech",
        is_overlap_cue=True,
    ),
}


def map_audioset_label(label: str) -> SoundMapping | None:
    """Map an AudioSet label into our 3-tier HCI taxonomy, or None if suppressed/unmapped."""
    if label in IGNORED_SPEECH_LABELS:
        return None
    if label in AUDIOSET_TAXONOMY:
        return AUDIOSET_TAXONOMY[label]
    # Catch all specific music genre labels (e.g. "Pop music", "Jazz", "Rock music")
    if "music" in label.lower():
        return SoundMapping("Music", "ambient", "music", "music")
    return None

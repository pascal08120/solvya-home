"""Persist previous-day EDF Tempo utility-meter buckets without changing any automation.

At each daily utility_meter reset, last_period represents the completed
civil day. We collect only when all six buckets (plus unknown) show the same
midnight reset, preventing silent partial day backfills.
"""
from __future__ import annotations

from datetime import timedelta
import logging
from zoneinfo import ZoneInfo

from homeassistant.core import HomeAssistant
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

_LOGGER = logging.getLogger(__name__)
PARIS = ZoneInfo("Europe/Paris")
BUCKETS = ("bleu_hc", "bleu_hp", "blanc_hc", "blanc_hp", "rouge_hc", "rouge_hp")
STORE_KEY = "solvya_home.tempo_archive"
STORE_VERSION = 1


class TempoArchive:
    """Archive six existing Utility Meter last_period values once per day."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.store = Store(hass, STORE_VERSION, STORE_KEY)
        self.records: dict[str, dict] = {}
        self.pending_records: dict[str, dict] = {}
        self.status = "En attente de la prochaine remise à zéro des compteurs."
        self._unsub = None

    async def async_start(self) -> None:
        saved = await self.store.async_load()
        if isinstance(saved, dict) and isinstance(saved.get("records"), dict):
            self.records = {
                date: row for date, row in saved["records"].items()
                if isinstance(date, str) and isinstance(row, dict)
            }
        if isinstance(saved, dict) and isinstance(saved.get("pending_records"), dict):
            self.pending_records = {
                date: row for date, row in saved["pending_records"].items()
                if isinstance(date, str) and isinstance(row, dict)
            }
        await self.async_collect()
        self._unsub = async_track_time_interval(
            self.hass, self.async_poll, timedelta(minutes=5)
        )

    async def async_poll(self, now) -> None:
        await self.async_collect()

    async def async_collect(self) -> None:
        """Get previous calendar day only after all seven meters reset at midnight."""
        today = dt_util.now().astimezone(PARIS).date()
        previous = today - timedelta(days=1)
        key = previous.isoformat()
        if key in self.records:
            self.status = "Dernière journée complète enregistrée : " + key
            return
        if key in self.pending_records:
            self.status = (
                "Journée conservée à vérifier : " + key
                + " (énergie non classée, coût non validé)."
            )
            return

        values: dict[str, float] = {}
        for bucket in (*BUCKETS, "inconnu"):
            entity = self.hass.states.get(
                "sensor.solvya_tempo_achat_jour_" + bucket
            )
            if entity is None:
                self.status = "Archive non disponible : compteur " + bucket + " absent."
                return
            reset_text = entity.attributes.get("last_reset")
            reset = dt_util.parse_datetime(reset_text) if isinstance(reset_text, str) else None
            if reset is None or reset.tzinfo is None:
                self.status = "Archive suspendue : remise à zéro non datée (" + bucket + ")."
                return
            local_reset = reset.astimezone(PARIS)
            if (local_reset.date() != today or local_reset.hour != 0
                    or local_reset.minute > 1):
                self.status = "Archive suspendue : remises à zéro non synchronisées."
                return
            value = entity.attributes.get("last_period")
            if value is None:
                self.status = "Archive suspendue : last_period absent (" + bucket + ")."
                return
            try:
                number = float(value)
            except (TypeError, ValueError):
                self.status = "Archive suspendue : valeur incorrecte (" + bucket + ")."
                return
            if not (0 <= number < 100000):
                self.status = "Archive suspendue : valeur hors bornes (" + bucket + ")."
                return
            values[bucket] = round(number, 6)

        if sum(values[bucket] for bucket in BUCKETS) == 0:
            # A freshly initialized meter can expose seven zero last_period
            # values without a real previous-day measurement. Do not invent it.
            self.status = "Archive suspendue : sept périodes nulles, couverture non vérifiable."
            return

        # No rates are written or backdated: the panel applies historical
        # tariffs only to these six measured energy buckets.
        record = {
            "buckets": {key: values[key] for key in BUCKETS},
            "unknown_kwh": values["inconnu"],
            "source": "utility_meter.last_period",
            "saved_at": dt_util.utcnow().isoformat(),
        }
        pending = values["inconnu"] > .001
        record["quality"] = "unclassified" if pending else "complete"
        destination = self.pending_records if pending else self.records
        destination[key] = record
        try:
            await self.store.async_save({
                "records": self.records,
                "pending_records": self.pending_records,
            })
        except Exception:
            destination.pop(key, None)
            _LOGGER.exception("Unable to persist daily Tempo archive %s", key)
            self.status = "Impossible d'enregistrer l'archive Tempo."
            return
        self.status = (
            "Journée Tempo sauvegardée à vérifier (kWh non classés) : " + key
            if pending else "Journée Tempo sauvegardée : " + key
        )
        _LOGGER.info("Archived Solvya Tempo day %s (%s)", key, record["quality"])

    def async_stop(self) -> None:
        if self._unsub is not None:
            self._unsub()
            self._unsub = None

    def snapshot(self) -> dict:
        return {
            "records": self.records,
            "pending_records": self.pending_records,
            "status": self.status,
            "count": len(self.records),
            "pending_count": len(self.pending_records),
        }

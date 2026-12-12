"""Switch platform for Samsung SmartThings AC (WindFree Mode)."""
import logging

from homeassistant.components.switch import SwitchEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.typing import ConfigType, DiscoveryInfoType
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from . import DOMAIN

_LOGGER = logging.getLogger(__name__)

async def async_setup_platform(
    hass: HomeAssistant,
    config: ConfigType,
    async_add_entities: AddEntitiesCallback,
    discovery_info: DiscoveryInfoType | None = None,
) -> None:
    """Set up the Samsung AC switch entities."""
    coordinator = hass.data[DOMAIN]["coordinator"]
    entities = []

    for dev_id in coordinator.data:
        entities.append(SamsungACWindFreeSwitch(coordinator, dev_id))

    async_add_entities(entities)


class SamsungACWindFreeSwitch(CoordinatorEntity, SwitchEntity):
    """Switch for toggling Samsung WindFree mode."""

    _attr_has_entity_name = True
    _attr_name = "WindFree Mode"
    _attr_icon = "mdi:weather-windy"

    def __init__(self, coordinator, device_id: str):
        super().__init__(coordinator)
        self.device_id = device_id
        dev_info = coordinator.data.get(device_id, {}).get("info", {})
        self.ac_name = dev_info.get("label", "Air Conditioner")
        self._attr_unique_id = f"samsung_ac_{device_id}_windfree"

    @property
    def _status(self):
        return self.coordinator.data.get(self.device_id, {}).get("status", {})

    @property
    def is_on(self) -> bool:
        """Return True if WindFree mode is active."""
        mode = self._status.get("custom.airConditionerOptionalMode", {}).get("acOptionalMode", {}).get("value")
        return mode in ("windFree", "windFreeSleep")

    async def async_turn_on(self, **kwargs) -> None:
        """Turn on WindFree mode."""
        await self.coordinator.send_command(
            self.device_id,
            "custom.airConditionerOptionalMode",
            "setAcOptionalMode",
            ["windFree"],
        )

    async def async_turn_off(self, **kwargs) -> None:
        """Turn off WindFree mode."""
        await self.coordinator.send_command(
            self.device_id,
            "custom.airConditionerOptionalMode",
            "setAcOptionalMode",
            ["off"],
        )

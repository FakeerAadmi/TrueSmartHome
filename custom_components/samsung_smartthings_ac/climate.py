"""Climate platform for Samsung SmartThings AC."""
import logging
from typing import Any

from homeassistant.components.climate import (
    ClimateEntity,
    ClimateEntityFeature,
    HVACMode,
)
from homeassistant.const import UnitOfTemperature
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.typing import ConfigType, DiscoveryInfoType
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from . import DOMAIN

_LOGGER = logging.getLogger(__name__)

HA_TO_ST_MODE = {
    HVACMode.COOL: "cool",
    HVACMode.DRY: "dry",
    HVACMode.FAN_ONLY: "fan",
    HVACMode.AUTO: "auto",
}

ST_TO_HA_MODE = {v: k for k, v in HA_TO_ST_MODE.items()}

async def async_setup_platform(
    hass: HomeAssistant,
    config: ConfigType,
    async_add_entities: AddEntitiesCallback,
    discovery_info: DiscoveryInfoType | None = None,
) -> None:
    """Set up the Samsung AC climate entities."""
    coordinator = hass.data[DOMAIN]["coordinator"]
    entities = []

    for dev_id, dev_data in coordinator.data.items():
        entities.append(SamsungACClimate(coordinator, dev_id))

    async_add_entities(entities)


class SamsungACClimate(CoordinatorEntity, ClimateEntity):
    """Representation of a Samsung Smart AI Air Conditioner."""

    _attr_has_entity_name = True
    _attr_native_temperature_unit = UnitOfTemperature.CELSIUS
    _attr_target_temperature_step = 1.0
    _attr_min_temp = 16.0
    _attr_max_temp = 30.0
    _attr_hvac_modes = [
        HVACMode.OFF,
        HVACMode.COOL,
        HVACMode.DRY,
        HVACMode.FAN_ONLY,
        HVACMode.AUTO,
    ]
    _attr_fan_modes = ["auto", "low", "medium", "high", "turbo"]
    _attr_swing_modes = ["fixed", "swing"]
    _attr_supported_features = (
        ClimateEntityFeature.TARGET_TEMPERATURE
        | ClimateEntityFeature.FAN_MODE
        | ClimateEntityFeature.SWING_MODE
        | ClimateEntityFeature.TURN_ON
        | ClimateEntityFeature.TURN_OFF
    )

    def __init__(self, coordinator, device_id: str):
        """Initialize the climate entity."""
        super().__init__(coordinator)
        self.device_id = device_id
        dev_info = coordinator.data.get(device_id, {}).get("info", {})
        self._attr_name = dev_info.get("label", "Air Conditioner")
        self._attr_unique_id = f"samsung_ac_{device_id}"

    @property
    def _status(self):
        """Return the main status dictionary for this device."""
        return self.coordinator.data.get(self.device_id, {}).get("status", {})

    @property
    def native_current_temperature(self) -> float | None:
        """Return current ambient temperature."""
        try:
            return float(self._status.get("temperatureMeasurement", {}).get("temperature", {}).get("value"))
        except (ValueError, TypeError):
            return None

    @property
    def native_target_temperature(self) -> float | None:
        """Return cooling setpoint temperature."""
        try:
            return float(self._status.get("thermostatCoolingSetpoint", {}).get("coolingSetpoint", {}).get("value"))
        except (ValueError, TypeError):
            return None

    @property
    def current_humidity(self) -> int | None:
        """Return relative humidity."""
        try:
            return int(self._status.get("relativeHumidityMeasurement", {}).get("humidity", {}).get("value"))
        except (ValueError, TypeError):
            return None

    @property
    def hvac_mode(self) -> HVACMode:
        """Return current HVAC mode."""
        power = self._status.get("switch", {}).get("switch", {}).get("value")
        if power == "off":
            return HVACMode.OFF
        st_mode = self._status.get("airConditionerMode", {}).get("airConditionerMode", {}).get("value")
        return ST_TO_HA_MODE.get(st_mode, HVACMode.COOL)

    @property
    def fan_mode(self) -> str | None:
        """Return fan mode."""
        return self._status.get("airConditionerFanMode", {}).get("fanMode", {}).get("value")

    @property
    def swing_mode(self) -> str | None:
        """Return vertical swing mode."""
        return self._status.get("samsungce.airConditionerAirFlowDirection", {}).get("verticalDirection", {}).get("value")

    async def async_set_hvac_mode(self, hvac_mode: HVACMode) -> None:
        """Set new HVAC mode."""
        if hvac_mode == HVACMode.OFF:
            await self.coordinator.send_command(self.device_id, "switch", "off")
            return

        # Ensure AC is powered on
        if self.hvac_mode == HVACMode.OFF:
            await self.coordinator.send_command(self.device_id, "switch", "on")

        st_mode = HA_TO_ST_MODE.get(hvac_mode)
        if st_mode:
            await self.coordinator.send_command(
                self.device_id,
                "airConditionerMode",
                "setAirConditionerMode",
                [st_mode],
            )

    async def async_set_temperature(self, **kwargs: Any) -> None:
        """Set target cooling temperature."""
        temp = kwargs.get("temperature")
        if temp is not None:
            await self.coordinator.send_command(
                self.device_id,
                "thermostatCoolingSetpoint",
                "setCoolingSetpoint",
                [int(round(temp))],
            )

    async def async_set_fan_mode(self, fan_mode: str) -> None:
        """Set fan mode."""
        await self.coordinator.send_command(
            self.device_id,
            "airConditionerFanMode",
            "setFanMode",
            [fan_mode],
        )

    async def async_set_swing_mode(self, swing_mode: str) -> None:
        """Set swing mode."""
        await self.coordinator.send_command(
            self.device_id,
            "samsungce.airConditionerAirFlowDirection",
            "setAirFlowDirection",
            [swing_mode],
        )

    async def async_turn_on(self) -> None:
        """Turn on the AC."""
        await self.coordinator.send_command(self.device_id, "switch", "on")

    async def async_turn_off(self) -> None:
        """Turn off the AC."""
        await self.coordinator.send_command(self.device_id, "switch", "off")

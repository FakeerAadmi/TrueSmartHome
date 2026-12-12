"""Sensor platform for Samsung SmartThings AC."""
import logging

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorStateClass,
)
from homeassistant.const import UnitOfEnergy, UnitOfPower, UnitOfTemperature, PERCENTAGE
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
    """Set up the Samsung AC sensor entities."""
    coordinator = hass.data[DOMAIN]["coordinator"]
    entities = []

    for dev_id in coordinator.data:
        entities.extend([
            SamsungACPowerSensor(coordinator, dev_id),
            SamsungACHumiditySensor(coordinator, dev_id),
            SamsungACTemperatureSensor(coordinator, dev_id),
            SamsungACEnergySensor(coordinator, dev_id),
        ])

    async_add_entities(entities)


class SamsungACBaseSensor(CoordinatorEntity, SensorEntity):
    """Base class for Samsung AC sensors."""

    _attr_has_entity_name = True

    def __init__(self, coordinator, device_id: str):
        super().__init__(coordinator)
        self.device_id = device_id
        dev_info = coordinator.data.get(device_id, {}).get("info", {})
        self.ac_name = dev_info.get("label", "Air Conditioner")

    @property
    def _status(self):
        return self.coordinator.data.get(self.device_id, {}).get("status", {})


class SamsungACPowerSensor(SamsungACBaseSensor):
    """Sensor for real-time electrical power draw in Watts."""

    _attr_name = "Active Power"
    _attr_device_class = SensorDeviceClass.POWER
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = UnitOfPower.WATT

    def __init__(self, coordinator, device_id: str):
        super().__init__(coordinator, device_id)
        self._attr_unique_id = f"samsung_ac_{device_id}_power"

    @property
    def native_value(self) -> float | None:
        try:
            return float(self._status.get("powerConsumptionReport", {}).get("powerConsumption", {}).get("value", {}).get("power", 0))
        except (ValueError, TypeError):
            return 0.0


class SamsungACHumiditySensor(SamsungACBaseSensor):
    """Sensor for relative humidity."""

    _attr_name = "Room Humidity"
    _attr_device_class = SensorDeviceClass.HUMIDITY
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = PERCENTAGE

    def __init__(self, coordinator, device_id: str):
        super().__init__(coordinator, device_id)
        self._attr_unique_id = f"samsung_ac_{device_id}_humidity"

    @property
    def native_value(self) -> int | None:
        try:
            return int(self._status.get("relativeHumidityMeasurement", {}).get("humidity", {}).get("value"))
        except (ValueError, TypeError):
            return None


class SamsungACTemperatureSensor(SamsungACBaseSensor):
    """Sensor for ambient room temperature."""

    _attr_name = "Room Temperature"
    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = UnitOfTemperature.CELSIUS

    def __init__(self, coordinator, device_id: str):
        super().__init__(coordinator, device_id)
        self._attr_unique_id = f"samsung_ac_{device_id}_temperature"

    @property
    def native_value(self) -> float | None:
        try:
            return float(self._status.get("temperatureMeasurement", {}).get("temperature", {}).get("value"))
        except (ValueError, TypeError):
            return None


class SamsungACEnergySensor(SamsungACBaseSensor):
    """Sensor for cumulative energy consumption in kWh."""

    _attr_name = "Energy Consumption"
    _attr_device_class = SensorDeviceClass.ENERGY
    _attr_state_class = SensorStateClass.TOTAL_INCREASING
    _attr_native_unit_of_measurement = UnitOfEnergy.KILO_WATT_HOUR

    def __init__(self, coordinator, device_id: str):
        super().__init__(coordinator, device_id)
        self._attr_unique_id = f"samsung_ac_{device_id}_energy"

    @property
    def native_value(self) -> float | None:
        try:
            wh = float(self._status.get("powerConsumptionReport", {}).get("powerConsumption", {}).get("value", {}).get("energy", 0))
            return round(wh / 1000.0, 2)
        except (ValueError, TypeError):
            return None

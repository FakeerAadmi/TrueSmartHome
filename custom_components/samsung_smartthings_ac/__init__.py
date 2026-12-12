"""Samsung SmartThings AC Integration for Home Assistant."""
import asyncio
from datetime import timedelta
import logging
import aiohttp

from homeassistant.core import HomeAssistant
from homeassistant.helpers.typing import ConfigType
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed
from homeassistant.helpers import discovery

_LOGGER = logging.getLogger(__name__)

DOMAIN = "samsung_smartthings_ac"
DEFAULT_SCAN_INTERVAL = timedelta(seconds=20)
API_BASE = "https://api.smartthings.com/v1"

async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Set up the Samsung SmartThings AC component."""
    if DOMAIN not in config:
        return True

    conf = config[DOMAIN]
    token = conf.get("token")
    if not token:
        _LOGGER.error("SmartThings token is missing in configuration.yaml")
        return False

    session = aiohttp.ClientSession()
    coordinator = SamsungACCoordinator(hass, session, token)
    
    await coordinator.async_refresh()
    
    hass.data.setdefault(DOMAIN, {})
    hass.data[DOMAIN]["coordinator"] = coordinator
    hass.data[DOMAIN]["session"] = session

    # Load platforms
    hass.async_create_task(
        discovery.async_load_platform(hass, "climate", DOMAIN, {}, config)
    )
    hass.async_create_task(
        discovery.async_load_platform(hass, "sensor", DOMAIN, {}, config)
    )
    hass.async_create_task(
        discovery.async_load_platform(hass, "switch", DOMAIN, {}, config)
    )

    return True


class SamsungACCoordinator(DataUpdateCoordinator):
    """Coordinator to poll and control Samsung AC devices via SmartThings REST API."""

    def __init__(self, hass: HomeAssistant, session: aiohttp.ClientSession, token: str):
        """Initialize the coordinator."""
        self.session = session
        self.token = token
        self.headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }
        self.devices = []

        super().__init__(
            hass,
            _LOGGER,
            name="Samsung SmartThings AC",
            update_interval=DEFAULT_SCAN_INTERVAL,
        )

    async def _async_update_data(self):
        """Fetch status for all discovered Samsung AC devices."""
        try:
            # Discover devices if not already done
            if not self.devices:
                async with self.session.get(f"{API_BASE}/devices", headers=self.headers, timeout=10) as resp:
                    if resp.status != 200:
                        raise UpdateFailed(f"Error fetching devices: {resp.status}")
                    data = await resp.json()
                    for item in data.get("items", []):
                        caps = [c.get("id") for c in item.get("components", [{}])[0].get("capabilities", [])]
                        # Look for AC capabilities
                        if "airConditionerMode" in caps or "thermostatCoolingSetpoint" in caps:
                            self.devices.append(item)
                            _LOGGER.info("Discovered Samsung AC: %s (%s)", item.get("label"), item.get("deviceId"))

            if not self.devices:
                _LOGGER.warning("No Samsung AC devices found on this SmartThings account")
                return {}

            device_states = {}
            for dev in self.devices:
                dev_id = dev["deviceId"]
                async with self.session.get(f"{API_BASE}/devices/{dev_id}/status", headers=self.headers, timeout=10) as resp:
                    if resp.status == 200:
                        st = await resp.json()
                        device_states[dev_id] = {
                            "info": dev,
                            "status": st.get("components", {}).get("main", {}),
                        }
                    else:
                        _LOGGER.warning("Failed to fetch status for AC %s: HTTP %s", dev_id, resp.status)

            return device_states

        except Exception as err:
            raise UpdateFailed(f"SmartThings communication error: {err}") from err

    async def send_command(self, device_id: str, capability: str, command: str, arguments: list = None):
        """Send a command to a Samsung AC device."""
        cmd_payload = {
            "commands": [
                {
                    "component": "main",
                    "capability": capability,
                    "command": command,
                    "arguments": arguments or [],
                }
            ]
        }
        try:
            async with self.session.post(
                f"{API_BASE}/devices/{device_id}/commands",
                headers=self.headers,
                json=cmd_payload,
                timeout=10,
            ) as resp:
                if resp.status == 200:
                    _LOGGER.debug("Command %s on %s succeeded", command, capability)
                    # Trigger immediate refresh so UI updates state
                    self.hass.async_create_task(self.async_request_refresh())
                    return True
                else:
                    body = await resp.text()
                    _LOGGER.error("Command failed: %s %s -> %s: %s", capability, command, resp.status, body)
                    return False
        except Exception as err:
            _LOGGER.error("Failed to execute command on SmartThings: %s", err)
            return False

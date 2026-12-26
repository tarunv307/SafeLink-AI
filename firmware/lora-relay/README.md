# SafeLink AI — Optional LoRa Relay

This module is an **optional future range-extender** for blind-spot corridors. Only deploy it after direct `accident-node` → `lora-gateway` communication is verified. It limits forwarding to `MAX_HOPS = 1` and tracks `(device_id, msg_id)` to prevent broadcast storms.

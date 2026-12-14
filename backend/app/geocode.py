"""Convierte un lugar escrito en texto en una coordenada aproximada (OpenStreetMap / Nominatim).

Política de uso de Nominatim: como máximo un pedido por segundo, User-Agent identificable
y atribución a OpenStreetMap. Por eso hay caché en memoria y una pausa entre pedidos.
"""

import threading
import time
from collections import OrderedDict

import httpx

from .config import settings

ATTRIBUTION = "Ubicación aproximada: © colaboradores de OpenStreetMap"
_lock = threading.Lock()
_last_call = 0.0
_cache: OrderedDict[tuple[str, str], dict | None] = OrderedDict()


class PlaceNotFound(Exception):
    pass


def geocode(query: str, country: str = "ar") -> dict:
    """Devuelve {name, latitude, longitude} del mejor resultado o lanza PlaceNotFound."""
    global _last_call
    key = (" ".join(query.lower().split()), country.lower())
    with _lock:
        if key in _cache:
            _cache.move_to_end(key)
            hit = _cache[key]
        else:
            wait = 1.1 - (time.monotonic() - _last_call)
            if wait > 0:
                time.sleep(wait)
            try:
                response = httpx.get(
                    settings().geocoder_url,
                    params={
                        "q": query,
                        "format": "jsonv2",
                        "limit": 1,
                        "countrycodes": country.lower(),
                        "accept-language": "es",
                    },
                    headers={"User-Agent": "LostThings/1.0 (+https://lostthings.us)"},
                    timeout=8,
                )
                response.raise_for_status()
                results = response.json()
            except (httpx.HTTPError, ValueError):
                raise PlaceNotFound("El servicio de ubicaciones no respondió. Reintentá.") from None
            finally:
                _last_call = time.monotonic()
            first = results[0] if results else None
            hit = (
                {
                    "name": first.get("display_name", query),
                    "latitude": round(float(first["lat"]), 5),
                    "longitude": round(float(first["lon"]), 5),
                }
                if first
                else None
            )
            _cache[key] = hit
            if len(_cache) > 512:
                _cache.popitem(last=False)
    if not hit or abs(hit["latitude"]) > 80:
        raise PlaceNotFound(
            f"No encontré «{query}». Probá con un barrio, una estación o una calle y la ciudad."
        )
    return hit

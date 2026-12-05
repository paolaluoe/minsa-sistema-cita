#!/usr/bin/env python3
"""
Consolidador de logs de las 4 fuentes (Práctica de Campo N.º 15 — Secciones 12, 14 y 15).
Lee archivos protegidos en backend/logs/ (JSONL propios y opcionalmente access.log / mysql-slow.log),
normaliza al formato común de 6 campos, evita duplicados al reimportar y genera:
  - backend/logs/registros.csv     (repositorio común normalizado, sin datos personales)
  - backend/logs/resultados.json   (conteos agregados por fuente para el dashboard Chart.js)
"""

import csv
import json
import os
import re
from collections import Counter
from datetime import datetime, timezone

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOG_DIR = os.path.join(BASE_DIR, "logs")

CAMPOS_COMUNES = ["timestamp", "source", "event", "status", "duration_ms", "request_id"]
FUENTES_VALIDAS = ("frontend", "server", "backend", "database")

# Patrón de Apache Access LOG (Sección 12)
PATRON_APACHE = re.compile(
    r'^(\S+) \S+ \S+ \[([^\]]+)\] "(\S+) (\S+) ([^"]+)" (\d+) (\S+)'
)

# Patrón de MySQL Slow Query LOG (Sección 14)
PATRON_MYSQL_TIME = re.compile(r'Query_time:\s*([\d.]+)')
PATRON_MYSQL_TS = re.compile(r'^#\s*Time:\s*(\S+)')


def cargar_jsonl(ruta, fuente_esperada):
    registros = []
    if not os.path.exists(ruta):
        return registros
    with open(ruta, encoding="utf-8") as archivo:
        for linea in archivo:
            linea = linea.strip()
            if not linea:
                continue
            try:
                d = json.loads(linea)
            except json.JSONDecodeError:
                continue
            source = str(d.get("source") or fuente_esperada).strip()
            if source not in FUENTES_VALIDAS:
                continue
            registros.append({
                "timestamp": str(d.get("timestamp", "")).strip(),
                "source": source,
                "event": str(d.get("event", "")).strip(),
                "status": str(d.get("status", "")).strip(),
                "duration_ms": "" if d.get("duration_ms") in (None, "") else str(d.get("duration_ms")),
                "request_id": str(d.get("request_id", "")).strip(),
            })
    return registros


def parsear_apache_access_log(ruta):
    """Extrae registros desde un Apache access.log sin exportar IPs ni query strings (Sección 12)."""
    registros = []
    if not os.path.exists(ruta):
        return registros
    with open(ruta, encoding="utf-8", errors="ignore") as archivo:
        for linea in archivo:
            m = PATRON_APACHE.match(linea.strip())
            if not m:
                continue
            _ip, fecha_raw, metodo, recurso, _proto, estado, _bytes = m.groups()
            recurso_limpio = recurso.split("?")[0]
            try:
                dt = datetime.strptime(fecha_raw, "%d/%b/%Y:%H:%M:%S %z").astimezone(timezone.utc)
                ts_utc = dt.strftime("%Y-%m-%dT%H:%M:%SZ")
            except ValueError:
                ts_utc = fecha_raw
            evento = f"{metodo}_{recurso_limpio.strip('/') or 'home'}"
            registros.append({
                "timestamp": ts_utc,
                "source": "server",
                "event": evento,
                "status": estado,
                "duration_ms": "",
                "request_id": "",
            })
    return registros


def parsear_mysql_slow_log(ruta):
    """Extrae consultas lentas desde mysql-slow.log sin copiar consultas sensibles (Sección 14)."""
    registros = []
    if not os.path.exists(ruta):
        return registros
    ultimo_ts = ""
    with open(ruta, encoding="utf-8", errors="ignore") as archivo:
        for linea in archivo:
            ts_m = PATRON_MYSQL_TS.match(linea)
            if ts_m:
                ultimo_ts = ts_m.group(1)
            q_m = PATRON_MYSQL_TIME.search(linea)
            if q_m:
                dur_ms = round(float(q_m.group(1)) * 1000)
                registros.append({
                    "timestamp": ultimo_ts,
                    "source": "database",
                    "event": "slow_query",
                    "status": "ok",
                    "duration_ms": str(dur_ms),
                    "request_id": "",  # El SGBD no incorpora request_id automáticamente (Sección 15)
                })
    return registros


def consolidar():
    os.makedirs(LOG_DIR, exist_ok=True)

    todos = []
    todos.extend(cargar_jsonl(os.path.join(LOG_DIR, "frontend.jsonl"), "frontend"))
    todos.extend(cargar_jsonl(os.path.join(LOG_DIR, "server.jsonl"), "server"))
    todos.extend(parsear_apache_access_log(os.path.join(LOG_DIR, "apache-access.log")))
    todos.extend(cargar_jsonl(os.path.join(LOG_DIR, "backend.jsonl"), "backend"))
    todos.extend(cargar_jsonl(os.path.join(LOG_DIR, "database.jsonl"), "database"))
    todos.extend(parsear_mysql_slow_log(os.path.join(LOG_DIR, "mysql-slow.log")))

    # Deduplicación determinista para evitar duplicados al repetir importaciones (Sección 15)
    vistos = set()
    unicos = []
    for r in todos:
        clave = tuple(r[c] for c in CAMPOS_COMUNES)
        if clave in vistos:
            continue
        vistos.add(clave)
        unicos.append(r)

    unicos.sort(key=lambda r: r["timestamp"])

    csv_path = os.path.join(LOG_DIR, "registros.csv")
    with open(csv_path, "w", newline="", encoding="utf-8") as f_csv:
        writer = csv.DictWriter(f_csv, fieldnames=CAMPOS_COMUNES)
        writer.writeheader()
        writer.writerows(unicos)

    # Agrupación y conteos por fuente (publica solo estadísticas agregadas, nunca logs crudos)
    conteos = {f: Counter() for f in FUENTES_VALIDAS}
    for r in unicos:
        clave_evento = (
            f"HTTP {r['status']} ({r['event']})"
            if r["source"] == "server" and r["status"]
            else (r["event"] or "desconocido")
        )
        conteos[r["source"]][clave_evento] += 1

    resultados = {f: dict(conteos[f]) for f in FUENTES_VALIDAS}
    json_path = os.path.join(LOG_DIR, "resultados.json")
    with open(json_path, "w", encoding="utf-8") as f_json:
        json.dump(resultados, f_json, indent=2, ensure_ascii=False)

    print(f"Consolidados {len(unicos)} registros únicos -> {csv_path}")
    print(f"Resumen agregado generado -> {json_path}")
    for fuente, mapa in resultados.items():
        print(f"  - {fuente}: {sum(mapa.values())} registros ({len(mapa)} tipos)")


if __name__ == "__main__":
    consolidar()

# Változásnapló

## 0.2.0 — 2026-12-21 — OctoPush MCP-profil (labor)

- Külön profil: agent ↔ MCP `client_id` kötés, OctoPush MCP-eszköznevek mint műveletek (d11dd28-hoz rögzítve), 24 órás felső határ.
- A RED jóváhagyási kapu (`partnr_set_request_status`) agentnek nem delegálható.
- Új okok: `client-mismatch`, `tool-not-granted`, `human-only-tool`.
- Bírálói függetlenség alapellenőrzése (`same-operator`, `self-review`, `duplicate-entity-id` — Codex review nyomán: kétértelmű identitásállapotot a lista sorrendje nem dönthet el).
- 32 golden vector, generátor és drift-teszt; három szerepfixture (builder / checker / narrative).
- A v0.1 modell és tesztjei változatlanok. Minden eredmény `authority: false`; nincs telepítés vagy integráció.

## 0.1.0 — 2026-11-07 — scaffold-javaslat

- Entitás-, delegálás-, kérés- és szintetikus bizonyítékmodell.
- Pontos scope-pal működő, állapotmentes policy-szimuláció.
- Időhatár, visszavonás, kontrollváltás, hibás szerepek és adatok tesztjei.
- Offline demo, architektúra, fenyegetési modell, roadmap és ADR.
- Nincs telepítés vagy működő alkalmazási integráció.

A tényleges tesztfuttatás és környezet az első PR leírásában szerepel. A helyi futás és a GitHub Actions eredménye külön bizonyíték.

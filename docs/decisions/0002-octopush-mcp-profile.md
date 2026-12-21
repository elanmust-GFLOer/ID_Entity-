# ADR-0002 — OctoPush MCP-profil (labor, v0.2)

Dátum: 2026-12-21.
Státusz: javasolt; a PR elfogadásával válhat a labor részévé. Nem hiteles grant-forrás (az a ROADMAP v0.2 sora, nyitott marad).

## Kontextus

Az OctoPush MCP-szerverére több AI-kliens (például Claude, ChatGPT, Grok) csatlakozhat ugyanannak a felhasználónak a nevében. Az OctoPush guard eszközönként és kliensenként szűr, de nem ismer feladatot, lejáratot, visszavonást vagy kontrollert. A v0.1 modell ezt tudja, de csak egy fixture-műveletre.

## Döntési javaslat

Külön profil (`id-entity.lab.octopush-mcp.v0.2`), a v0.1 változatlan:

- Az agent-entitás pontosan egy MCP OAuth `client_id`-hoz kötött (`mcpClientId`); más fajta entitásnál ez `null`.
- A grant műveletei az OctoPush MCP-eszközök nevei, a `tool-catalog.ts` d11dd28 állapotához rögzítve; ismeretlen eszköz mindig elutasítva. Rendezett, egyedi lista, egy erőforrás, legfeljebb 24 óra.
- Erőforrás: `octopush:own-account` vagy `octopush:(agent|thread|project):<uuid>`; nincs wildcard.
- `partnr_set_request_status` (a RED döntések emberi jóváhagyása) agentnek soha nem adható: az ilyen grant egészében elutasítva.
- Új elutasítási okok: `client-mismatch`, `tool-not-granted`, `human-only-tool`.
- `assessReviewerIndependence`: azonos kontrollerű agentek és a kontrollerük nem független bírálók (`same-operator`); a „független” eredmény csak állított, nem igazolt.
- Golden vectorok (`vectors/octopush-mcp-v0.2.json`): kézzel írt elvárt eredmények; egy host bájtmásolatként átveheti és saját implementációját ellenőrizheti velük.

Minden eredmény `authority: false`. Nincs backend, aláírás, tárolás, replayvédelem vagy XP.

## Következmény és újravizsgálat

Az OctoPush guard egy későbbi, külön jóváhagyott lépésben ugyanezt a döntést hozhatja, ha egy kliensnek van grantje (DRY-01 D2). Ehhez tárolás (migráció) és tulajdonosi döntés kell. A katalógus változásakor a profilt újra kell rögzíteni. Hordozható, aláírt grant (például EIP-712) külön ADR.

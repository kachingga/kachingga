# Dependencias y vulnerabilidades

> **Aplica a:** `.github/dependabot.yml`, `.github/workflows/audit.yml`, PRs de Dependabot, `bun audit`, actualizar paquetes. **Si cambiás algo de esto, actualizá este archivo en el mismo PR.**

## Qué corre solo

| Qué | Cuándo | Cómo avisa |
|-----|--------|------------|
| **`bun audit`** (`audit.yml`): vulnerabilidades altas o críticas en `bun.lock`, incluidas las indirectas | Todos los días, 9:00 | Falla el workflow y GitHub manda un mail a quien creó o cambió por última vez el horario |
| **Dependabot, paquetes:** un PR con todas las minor y patch, uno de Prisma, uno de React y uno por cada versión mayor | Lunes, 9:00 | PR asignado a Galo |
| **Dependabot, GitHub Actions** | Una vez por mes | PR asignado a Galo |
| **Alertas de Dependabot** | Cuando GitHub detecta una | Pestaña Security. **No alcanzan para los paquetes:** GitHub no documenta que lean `bun.lock`, y Dependabot no hace PRs de seguridad para Bun. Por eso existe `audit.yml` |

- Dependabot espera **7 días** desde que se publica una versión (30 si es mayor): una versión maliciosa suele detectarse en los primeros días.
- `audit.yml` **no dice cuáles son** las vulnerabilidades: los logs son públicos (`CLAUDE.md` → "Seguridad").
- **Nada se mergea solo.** Un merge hecho con el token de Actions no dispara el CI en `main`, y `production` exige ese CI para promover. Además, es código de terceros.
- Los PRs de Dependabot corren los E2E **sin los recorridos con API**: no reciben los secrets `E2E_*`, y no hay que dárselos (correrían paquetes nuevos con acceso a la base de dev).

## Si falla `audit.yml`

1. Correr `bun audit` en local. Si no aparece nada alto ni crítico, fue un problema de red: volver a correr el workflow.
2. Ver si nos afecta: si corre en prod o es solo de desarrollo, y si usamos lo vulnerable.
3. **Dependencia directa:** `bun update <paquete>` dentro de su workspace.
4. **Indirecta:** actualizar el paquete que la trae. Si la fija en una versión vulnerable, `overrides` en el `package.json` raíz (ver `docs/claude/repo/tooling.md`).
5. **Sin arreglo, y no nos afecta:** sumar `--ignore=<id>` al comando de `audit.yml`, con un comentario que diga por qué y cuándo sacarlo.
6. PR, y promover a prod si corre ahí. Si alguien pudo haberla usado contra nosotros: `docs/claude/repo/incidentes.md`.

## Revisar un PR de Dependabot

- **Minor y patch:** con el CI y los E2E en verde, se mergea. Si algo falla, se arregla en la misma branch o se saca ese paquete.
- **Mayor:** leer antes las notas de la versión. Si no conviene todavía, cerrar el PR: Dependabot no vuelve a proponer esa versión.
- **TypeScript y React** van a la misma versión en todos los workspaces (`docs/claude/repo/tooling.md`).
- **Prisma:** ver si ya se pueden sacar los `overrides`.

**A mano** quedan la versión de Bun (`bun-version` en los workflows) y la imagen de Postgres del backup (`DEPLOY.md` → "Backups").

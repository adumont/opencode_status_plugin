# opencode-status-plugin

Plugin para opencode que actualiza el título de la terminal con el estado de la sesión.

## Iconos de estado

- 🟢 `idle`: sesión en espera
- 🔸🔶 `busy`: sesión activa
- 🔴 `error`: error en la sesión o ejecución
- ⚠️ `permission.asked`: opencode esperando confirmación del usuario
- ❓ `question` (tool `question`): opencode haciendo una pregunta al usuario

## Build

Genera el bundle que opencode cargará desde `dist/plugin.js`:

```powershell
bun run build
```

## Crear el tarball

Desde la raíz del proyecto, crea el paquete `.tgz` con npm:

```powershell
bun run build
npm pack
```

Eso crea un archivo parecido a este:

```text
opencode-status-plugin-0.1.0.tgz
```

## Instalar en opencode

Apunta tu configuración global de opencode al archivo `.tgz`:

```json
{
  "plugin": ["C:/Projects/opencode_status_plugin/opencode-status-plugin-0.1.0.tgz"]
}
```

Si cambias la versión o el nombre del paquete, el nombre del tarball también cambia.

## Flujo recomendado

1. Ejecuta `bun run build`.
2. Ejecuta `npm pack`.
3. Copia la ruta exacta del `.tgz` al `plugin` de `opencode.json` o `opencode.jsonc`.
4. Reinicia opencode.

## Instalación global por copia de archivo

Si prefieres no usar tarball, también puedes copiar el bundle al directorio global de plugins:

```powershell
bun run build
$dest = Join-Path $env:USERPROFILE ".config\opencode\plugins"
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Copy-Item -Force .\dist\plugin.js (Join-Path $dest "status.js")
```

Luego reinicia opencode.

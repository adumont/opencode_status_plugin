# opencode-status-plugin

Plugin de OpenCode V2 que actualiza el título de la terminal con estados distintos de pestañas ocupadas, con actividad sin leer o atención pendiente. Muestra un solo icono por estado; al abrir una pestaña y marcarla como leída, su icono desaparece si no quedan otras con ese estado. Esta versión TUI no es compatible con OpenCode V1.

## Iconos de estado

- 🟢 `idle`: sesión en espera
- 🔸🔶 `busy`: sesión activa
- 🔴 `error`: error en la sesión o ejecución
- ⚠️ `permission.asked`: opencode esperando confirmación del usuario
- ❓ `question` (`form.created`): OpenCode esperando una respuesta del usuario

## Build

Genera el bundle TUI que OpenCode V2 cargará desde `dist/plugin.js`:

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
opencode-status-plugin-0.2.3.tgz
```

## Instalar en OpenCode V2

OpenCode descubre plugins TUI bajo `%USERPROFILE%\.config\opencode\plugins`. Extrae el tarball en su propio directorio:

```powershell
$dest = Join-Path $env:USERPROFILE ".config\opencode\plugins\opencode-status-plugin"
New-Item -ItemType Directory -Force -Path $dest | Out-Null
tar -xzf .\opencode-status-plugin-0.2.3.tgz -C $dest --strip-components 1
```

No requiere una entrada en `cli.json`. Reinicia el cliente TUI para cargar el plugin. Si cambias la versión, actualiza el tarball de ese directorio.

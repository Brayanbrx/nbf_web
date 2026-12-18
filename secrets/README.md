# secrets/

Carpeta de secretos locales montados como Docker secrets. **Su contenido nunca se versiona**: solo este README.

Genera los secretos de desarrollo con:

```bash
./scripts/init-secrets.sh        # Linux / WSL2 / Git Bash
./scripts/init-secrets.ps1       # PowerShell
```

| Archivo | Uso |
| --- | --- |
| `db_superuser_password` | Superusuario `postgres` (solo inicialización de la base) |
| `db_migrator_password` | Usuario `saludplena_migrator` (DDL; job `migration`) |
| `db_app_password` | Usuario `saludplena_app` (DML; backend en ejecución) |

En staging y producción los secretos se crean en el servidor con valores propios; nunca se copian los de desarrollo.

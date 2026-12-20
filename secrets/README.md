# secrets/

Carpeta de secretos locales montados como Docker secrets. **Su contenido nunca se versiona**: solo este README.

Genera los secretos de desarrollo con:

```bash
bash scripts/init-secrets.sh     # Linux / WSL2 / Git Bash
./scripts/init-secrets.ps1       # PowerShell
```

| Archivo | Uso |
| --- | --- |
| `db_superuser_password` | Superusuario `postgres` (solo inicialización de la base) |
| `db_migrator_password` | Usuario `saludplena_migrator` (DDL; job `migration`) |
| `db_app_password` | Usuario `saludplena_app` (DML; backend en ejecución) |
| `app_encryption_key` | Clave con la que el backend cifra los correos pendientes de envío (mínimo 32 caracteres) |
| `bootstrap_admin_password` | Contraseña del primer administrador del panel. Solo se usa si no hay usuarios; el panel obliga a cambiarla al entrar |
| `mail_password` | Contraseña SMTP. La da el proveedor de correo; vacía en desarrollo |

En staging y producción los secretos se crean en el servidor con valores propios; nunca se copian los de desarrollo.

**Permisos en Linux:** la carpeta va en `700` y los archivos en `644`. Compose monta cada archivo con los permisos del host y los contenedores no corren como root (`postgres` uid 999, `app` uid 10001): con `600` no podrían leerlo. Nadie más del host entra en la carpeta.

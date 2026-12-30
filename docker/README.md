# Lancer SmartCollab avec Docker

Il faut seulement Docker Desktop. Depuis la racine du projet :

```powershell
copy docker\.env.example docker\.env     # puis mettez GEMINI_API_KEY dedans
docker compose -f docker/docker-compose.yml up -d --build
```

- Application : http://localhost:5173
- API (gateway) : http://localhost:8080
- phpMyAdmin : http://localhost:8085
- Base : localhost:3307

```powershell
docker compose -f docker/docker-compose.yml ps                 # état
docker compose -f docker/docker-compose.yml logs -f prof       # logs d'un service
docker compose -f docker/docker-compose.yml down               # arrêter (données gardées)
```

Après une modification du code, relancez la commande `up -d --build`.

## Emporter les données sur un autre PC

`backup.sql` (à la racine) n'est importé qu'au premier démarrage. Avant de copier le projet, mettez-le à jour :

```powershell
docker exec emsicollab-mysql sh -c "mariadb-dump -uroot --databases auth_db admin_db student_db prof_db chat_db > /tmp/backup.sql"
docker cp emsicollab-mysql:/tmp/backup.sql backup.sql
```

Copiez aussi `admin-service/backend/uploads`, `admin-service/backend/.env` et `chat-service/backend/uploads`.

`down -v` efface la base, puis `backup.sql` est réimporté au prochain `up`.

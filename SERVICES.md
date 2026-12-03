# EMSICollab — microservices actuels

```
 navigateur ── frontends (un par service) ──┐
   :5173 auth   :5174 admin   :5175 student │
                                            ▼
                                  gateway-service :8080   (point d'entrée unique)
                     ┌──────────────────────┼──────────────────────┐
                     ▼                      ▼                      ▼
              auth-service :8081    admin-service :8084    student-service :8086  prof-service :8087
                 auth_db                admin_db               student_db            prof_db
```

| Service | Port | Base MySQL | Frontend (dans le dossier du service, à côté de `backend/`) | Rôle |
| :-- | :-- | :-- | :-- | :-- |
| `gateway-service` | 8080 | — | — | Route `/api/v1/auth, users` → auth ; `/api/v1/admin, /uploads` → admin ; `/api/v1/skills, students` → student ; `/api/v1/projects` → prof. CORS centralisé. |
| `auth-service` | 8081 | `auth_db` (users, user_groupes) | `auth-service/frontend` (5173) : page de login | login / register, JWT (avec le **rôle**), `/users/me`, API interne `/api/v1/internal/users/**` |
| `admin-service` | 8084 | `admin_db` (admin_audit_log) | `admin-service/frontend` (5174) : espace administrateur | créer / modifier / supprimer étudiants et professeurs, photos, `.env`, liste des comptes. Rôle ADMIN. |
| `student-service` | 8086 | `student_db` (skills, user_skills) | `student-service/frontend` (5175) : espace étudiant | catalogue de compétences + compétences des étudiants |
| `prof-service` | 8087 | `prof_db` (projects) | `prof-service/frontend` (5176) : espace professeur | le professeur crée / modifie / publie / archive / supprime ses projets (status DRAFT, PUBLISHED, ASSIGNED, COMPLETED, ARCHIVED ; équipe min/max ; année ; deadline) |

## Flux
1. `localhost:5173` (frontend auth) → `POST /auth/login` via la gateway → `token` + `user.role`.
2. Si `ADMIN` : appel de `/admin/session` (service admin joignable ?). Puis redirection vers le frontend du rôle avec le JWT dans l'URL : `ADMIN → :5174`, `STUDENT → :5175`, `PROFESSOR → :5176` (`http://…/#token=…`, rangé dans le localStorage de ce frontend puis effacé de l'URL).
3. Chaque frontend appelle uniquement la gateway (`VITE_API_URL=http://localhost:8080/api/v1`).
4. Quand un professeur est supprimé, admin-service demande à prof-service d'effacer ses projets (comme pour les compétences d'un étudiant).
5. Les services se parlent aussi **par la gateway** : `admin-service` → `/api/v1/internal/users/**` (auth) et `/api/v1/internal/students/**` (student), avec le JWT ADMIN de la requête. Chaque service vérifie lui-même le JWT (même `jwt.secret` / `JWT_SECRET`).
6. Déconnexion dans un frontend → retour sur le frontend auth (`/login`).

## Lancer tous les services (Linux / macOS, Bash)

Pré-requis : Docker Compose, Java 21, Maven, Node.js + npm. Les commandes ci-dessous utilisent le MySQL Docker du projet (`localhost:3307`, utilisateur `root`, mot de passe `rootpassword`). Lance d'abord la base :

```bash
docker compose -f docker/docker-compose.yml up -d
docker compose -f docker/docker-compose.yml ps
```

Laisse la base tourner. Ouvre **9 terminaux** depuis la racine du dépôt et lance une commande par terminal. Le préfixe `SPRING_DATASOURCE_*` relie les backends au port Docker `3307` (les valeurs par défaut des fichiers de config sont prévues pour un MySQL local/XAMPP sur `3306`).

Pour démarrer les 9 services en une fois en arrière-plan, depuis la racine du dépôt :

```bash
bash scripts/dev-up.sh
```

Les logs sont dans `/tmp/smartcollab-dev/`. Pour arrêter les services (MySQL reste lancé) :

```bash
bash scripts/dev-down.sh
```

### Backends — 5 terminaux

```bash
cd gateway-service/backend && mvn spring-boot:run
```

```bash
cd auth-service/backend && SPRING_DATASOURCE_URL='jdbc:mysql://localhost:3307/auth_db?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC&createDatabaseIfNotExist=true' SPRING_DATASOURCE_USERNAME=root SPRING_DATASOURCE_PASSWORD=rootpassword mvn spring-boot:run
```

```bash
cd admin-service/backend && SPRING_DATASOURCE_URL='jdbc:mysql://localhost:3307/admin_db?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC&createDatabaseIfNotExist=true' SPRING_DATASOURCE_USERNAME=root SPRING_DATASOURCE_PASSWORD=rootpassword mvn spring-boot:run
```

```bash
cd student-service/backend && SPRING_DATASOURCE_URL='jdbc:mysql://localhost:3307/student_db?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC&createDatabaseIfNotExist=true' SPRING_DATASOURCE_USERNAME=root SPRING_DATASOURCE_PASSWORD=rootpassword mvn spring-boot:run
```

```bash
cd prof-service/backend && SPRING_DATASOURCE_URL='jdbc:mysql://localhost:3307/prof_db?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC&createDatabaseIfNotExist=true' SPRING_DATASOURCE_USERNAME=root SPRING_DATASOURCE_PASSWORD=rootpassword mvn spring-boot:run
```

### Frontends — 4 autres terminaux

Les dépendances sont déjà installées ? Lance seulement `npm run dev`. Sinon, fais `npm install` une première fois dans chaque dossier, puis lance le serveur.

```bash
cd auth-service/frontend && npm install && npm run dev
```

```bash
cd admin-service/frontend && npm install && npm run dev
```

```bash
cd student-service/frontend && npm install && npm run dev
```

```bash
cd prof-service/frontend && npm install && npm run dev
```

Ouvre **http://localhost:5173**. Vite expose aussi les espaces par rôle sur `5174` (admin), `5175` (étudiant) et `5176` (professeur). Garde les 9 terminaux ouverts pendant l'utilisation.

Si tu utilises XAMPP/MySQL local au lieu du conteneur, démarre MySQL sur `3306` et enlève les trois variables `SPRING_DATASOURCE_*` des quatre commandes de backend avec base de données.

Pour arrêter MySQL Docker :

```bash
docker compose -f docker/docker-compose.yml down
```

## Migration des données historiques

La base historique `emsicollab` contient `users`, `skills` et `user_skills`. Le script [migration/migrate-legacy-emsicollab.sql](migration/migrate-legacy-emsicollab.sql) ajoute les lignes absentes dans `auth_db` et `student_db`, en associant les comptes par email et les compétences par nom. Il est réexécutable et ne supprime ni ne remplace les données actuelles. Les autres tables (`admin_audit_log`, `projects`) résident déjà dans leurs bases de service et n'ont pas de table source dans `emsicollab`.

Pour le lancer depuis la racine du dépôt :

```bash
docker exec -i emsicollab-mysql mysql -uroot -prootpassword < migration/migrate-legacy-emsicollab.sql
```

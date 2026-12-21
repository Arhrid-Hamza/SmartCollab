# EMSICollab — microservices actuels

```
 navigateur ── frontend/ (un seul, React, :5173)
                    │
                    ▼
          gateway-service :8080   (point d'entrée unique)
   ┌────────────┬────────┴────────┬──────────────┬──────────────┐
   ▼            ▼                 ▼              ▼              ▼
auth-service  admin-service  student-service  prof-service  chat-service
   :8081         :8084           :8086          :8087          :8088
  auth_db       admin_db       student_db      prof_db        chat_db
```

Les services ne contiennent que leur **backend** (`<service>/backend`). Le frontend est unique, dans `frontend/`.

| Module | Port | Base MySQL | Rôle |
| :-- | :-- | :-- | :-- |
| `frontend` | 5173 | — | Application React unique : page de login, puis espace **admin**, **professeur** ou **étudiant** selon le rôle. Ne parle qu'à la gateway. |
| `gateway-service` | 8080 | — | Route `/api/v1/auth, users` → auth ; `/api/v1/admin, /uploads` → admin ; `/api/v1/skills, students` → student ; `/api/v1/projects` → prof ; `/api/v1/chat` et `/ws/chat` (WebSocket) → chat. CORS centralisé. |
| `auth-service` | 8081 | `auth_db` (users, user_groupes) | login / register, JWT (avec le **rôle**), `/users/me`, API interne `/api/v1/internal/users/**` |
| `admin-service` | 8084 | `admin_db` (admin_audit_log) | créer / modifier / supprimer étudiants et professeurs, photos, `.env`, liste des comptes. Rôle ADMIN. |
| `student-service` | 8086 | `student_db` (skills, user_skills) | catalogue de compétences + compétences des étudiants |
| `prof-service` | 8087 | `prof_db` (projects) | le professeur crée / modifie / publie / archive / supprime ses projets (status DRAFT, PUBLISHED, ASSIGNED, COMPLETED, ARCHIVED ; équipe min/max ; année ; deadline) |
| `chat-service` | 8088 | `chat_db` | messagerie des groupes de projet : API REST `/api/v1/chat/**` + WebSocket `/ws/chat` (via la gateway). Vérifie le JWT d'auth-service (même `jwt.secret`). Squelette prêt : démarre, mais n'a pas encore de messages. |

## Flux
1. `localhost:5173` (frontend) → `POST /auth/login` via la gateway → `token` + `user.role`. Le JWT est gardé dans le `localStorage` du frontend (une seule session).
2. Si `ADMIN` : appel de `/admin/session` (service admin joignable ?). Ensuite le frontend affiche l'espace du rôle : `ADMIN` → admin, `PROFESSOR` → professeur, `STUDENT` → étudiant.
3. Le frontend appelle uniquement la gateway (`VITE_API_URL=http://localhost:8080/api/v1`, voir `frontend/.env.example`).
4. Quand un professeur est supprimé, admin-service demande à prof-service d'effacer ses projets (comme pour les compétences d'un étudiant).
5. Les services se parlent aussi **par la gateway** : `admin-service` → `/api/v1/internal/users/**` (auth), `/api/v1/internal/students/**` (student) et `/api/v1/internal/professors/**` (prof), avec le JWT ADMIN de la requête. Chaque service vérifie lui-même le JWT (même `jwt.secret` / `JWT_SECRET`).
6. Déconnexion → retour sur `/login`.

## Page étudiant (cartes des professeurs)
- `GET /api/v1/users/me/professors` (auth-service, rôle STUDENT) : professeurs du **même campus** (ou campus `ALL`) dont un enseignement correspond au **niveau** et au **groupe** de l'étudiant. Une carte par (professeur, module).
- `GET` / `POST /api/v1/students/me/visits` (student-service, table `module_visits` dans `student_db`) : date de dernière ouverture de chaque carte (affichée en bas à droite). Le clic sur une carte enregistre la visite puis ouvre `/modules/:professorId?module=…` (page vide pour l'instant).
- Quand un étudiant est supprimé, ses compétences et ses visites sont effacées dans `student_db`.

## Lancer tous les services (Linux / macOS, Bash)

Pré-requis : Docker Compose, Java 21, Maven, Node.js + npm. Les commandes ci-dessous utilisent le MySQL Docker du projet (`localhost:3307`, utilisateur `root`, mot de passe `rootpassword`). Lance d'abord la base :

```bash
docker compose -f docker/docker-compose.yml up -d
docker compose -f docker/docker-compose.yml ps
```

Laisse la base tourner. Ouvre **7 terminaux** depuis la racine du dépôt et lance une commande par terminal. Le préfixe `SPRING_DATASOURCE_*` relie les backends au port Docker `3307` (les valeurs par défaut des fichiers de config sont prévues pour un MySQL local/XAMPP sur `3306`).

Pour démarrer les 7 processus (6 backends + frontend) en une fois en arrière-plan, depuis la racine du dépôt :

```bash
bash scripts/dev-up.sh
```

Les logs sont dans `/tmp/smartcollab-dev/`. Pour arrêter les services (MySQL reste lancé) :

```bash
bash scripts/dev-down.sh
```

### Backends — 6 terminaux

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

```bash
cd chat-service/backend && SPRING_DATASOURCE_URL='jdbc:mysql://localhost:3307/chat_db?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC&createDatabaseIfNotExist=true' SPRING_DATASOURCE_USERNAME=root SPRING_DATASOURCE_PASSWORD=rootpassword mvn spring-boot:run
```

### Frontend — 1 terminal

Première fois : `npm install`, ensuite seulement `npm run dev`.

```bash
cd frontend && npm install && npm run dev
```

Ouvre **http://localhost:5173**. Garde les 7 terminaux ouverts pendant l'utilisation.

Si tu utilises XAMPP/MySQL local au lieu du conteneur, démarre MySQL sur `3306` et enlève les trois variables `SPRING_DATASOURCE_*` des cinq commandes de backend avec base de données.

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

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

## Lancer (MySQL/XAMPP démarré)
```
cd gateway-service\backend && mvn spring-boot:run
cd auth-service\backend    && mvn spring-boot:run
cd admin-service\backend   && mvn spring-boot:run
cd student-service\backend && mvn spring-boot:run
cd prof-service\backend    && mvn spring-boot:run

cd auth-service\frontend    && npm install && npm run dev   # :5173
cd admin-service\frontend   && npm install && npm run dev   # :5174
cd student-service\frontend && npm install && npm run dev   # :5175
cd prof-service\frontend    && npm install && npm run dev   # :5176
```
Ouvrir **http://localhost:5173**.

## Migration des compétences existantes
`migration/split-skills-from-auth.sql`

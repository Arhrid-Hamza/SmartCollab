# EMSICollab

EMSICollab, aussi appelé SmartCollab, est une plateforme web de gestion des projets académiques à l'EMSI. Elle réunit les étudiants, les enseignants et les administrateurs autour des sujets, des équipes, du suivi et des échanges.

## Fonctionnalités

| Espace | Utilisation |
| --- | --- |
| Étudiant | Consulter les sujets et les modules, renseigner ses compétences, constituer une équipe, suivre les tâches et échanger avec les participants. |
| Professeur | Publier et gérer des sujets, examiner les candidatures, suivre les équipes et partager des ressources pédagogiques. |
| Administrateur | Gérer les comptes et les informations académiques des campus, consulter les opérations administratives. |
| Messagerie | Échanger directement ou dans le contexte d'un projet, avec des pièces jointes et des mises à jour en temps réel. |

## Architecture

Le dépôt contient une application React et six services Spring Boot. La gateway reçoit les requêtes du navigateur et les dirige vers le service concerné. Les services métier disposent de bases logiques distinctes dans MariaDB.

```mermaid
flowchart TB
    Web["Application React · 5173"] --> Gateway["Gateway · 8080"]
    Gateway --> Auth["Auth · 8081"]
    Gateway --> Admin["Admin · 8084"]
    Gateway --> Student["Student · 8086"]
    Gateway --> Prof["Prof · 8087"]
    Gateway --> Chat["Chat · 8088"]
    Auth --> DB[("MariaDB / MySQL")]
    Admin --> DB
    Student --> DB
    Prof --> DB
    Chat --> DB
```

Les responsabilités, les communications entre services et les couches applicatives sont décrites dans [SERVICES.md](SERVICES.md).

## Organisation du dépôt

| Dossier | Contenu |
| --- | --- |
| `frontend/` | Application React, pages par rôle et composants partagés |
| `gateway-service/backend/` | Routage des requêtes HTTP et WebSocket |
| `auth-service/backend/` | Comptes et profils |
| `admin-service/backend/` | Administration des comptes et des campus |
| `student-service/backend/` | Compétences, équipes et progression |
| `prof-service/backend/` | Projets, candidatures et ressources pédagogiques |
| `chat-service/backend/` | Conversations, messages et pièces jointes |
| `docker/` | MariaDB, phpMyAdmin et initialisation locale |
| `scripts/` | Démarrage et arrêt des processus de développement |

## Démarrage local

Prérequis

- JDK 21 et Maven
- Node.js 20.19+ ou 22.12+ et npm
- Docker avec Docker Compose, ou une instance MySQL/MariaDB locale

### Avec Docker

Depuis la racine du dépôt, démarrer la base sur le port utilisé par le script de développement.

```bash
DB_PORT=3307 docker compose -f docker/docker-compose.yml up -d
docker compose -f docker/docker-compose.yml ps
cd frontend
npm ci
cd ..
bash scripts/dev-up.sh
```

Ouvrir [http://localhost:5173](http://localhost:5173). La gateway écoute sur `8080` et phpMyAdmin est disponible sur [http://localhost:8085](http://localhost:8085).

Le script écrit les journaux dans `/tmp/smartcollab-dev/`. Les services démarrent en arrière-plan et peuvent prendre quelques secondes.

```bash
bash scripts/dev-down.sh
DB_PORT=3307 docker compose -f docker/docker-compose.yml down
```

La commande `down` conserve le volume de données. L'initialisation Docker utilise les fichiers SQL du dépôt lors de la création du volume.

### Avec une base locale

Les fichiers de configuration des backends utilisent par défaut `localhost:3306`. Préparer les bases `auth_db`, `admin_db`, `student_db`, `prof_db` et `chat_db` dans MySQL/MariaDB. Pour chaque service utilisant une base, adapter au besoin les variables `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` et `SPRING_DATASOURCE_PASSWORD`.

Pour compiler les backends depuis la racine

```bash
mvn -DskipTests package
```

Chaque module produit un JAR dans son dossier `backend/target/`. Le frontend se lance depuis `frontend/` avec `npm run dev`. Les services peuvent aussi démarrer individuellement avec `mvn spring-boot:run` depuis leur dossier `backend/`, en utilisant les paramètres de connexion à la base correspondante.

## Documentation complémentaire

- [Architecture et responsabilités des services](SERVICES.md)
- [Configuration de la base locale](docker/README.md)

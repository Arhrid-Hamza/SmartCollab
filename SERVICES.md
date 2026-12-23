# Architecture de l'application EMSICollab

## Vue d'ensemble

L'application utilise un monorepo Maven pour les backends et un frontend React commun. Le navigateur accède à la gateway sur le port 8080. Chaque service métier possède sa propre base logique dans l'instance MariaDB ou MySQL.

```mermaid
flowchart LR
    UI["React / Vite · 5173"] --> GW["Spring Cloud Gateway · 8080"]
    subgraph Backend["Services Spring Boot"]
        A["Auth · 8081"]
        B["Admin · 8084"]
        S["Student · 8086"]
        P["Prof · 8087"]
        C["Chat · 8088"]
    end
    GW --> A
    GW --> B
    GW --> S
    GW --> P
    GW -->|"REST / WebSocket"| C
    A --> D1[("auth_db")]
    B --> D2[("admin_db")]
    S --> D3[("student_db")]
    P --> D4[("prof_db")]
    C --> D5[("chat_db")]
```

Les bases représentées sont des espaces logiques distincts. En développement, elles peuvent partager une instance MariaDB dans Docker.

## Responsabilités

| Service | Port | Responsabilité principale |
| --- | --- | --- |
| Gateway | 8080 | Acheminer les appels HTTP et les connexions WebSocket vers les services. |
| Auth | 8081 | Gérer les comptes, les profils et la connexion à l'application. |
| Admin | 8084 | Administrer les étudiants, professeurs et responsables de campus. |
| Student | 8086 | Gérer les compétences, les équipes, les tâches et les visites de modules. |
| Prof | 8087 | Gérer les projets, les candidatures, les étapes et les ressources pédagogiques. |
| Chat | 8088 | Gérer les conversations de projet et les échanges directs, avec les pièces jointes. |

## Couches applicatives

Les backends sont organisés autour de contrôleurs, de services métier et de composants de persistance. Les contrôleurs exposent les opérations HTTP ou les échanges de messagerie. Les services appliquent les règles métier. Les repositories assurent l'accès aux données des services qui utilisent la persistance.

```mermaid
flowchart TD
    View["Présentation · React"] --> Controller["Contrôleur du service"]
    Controller --> Business["Service métier"]
    Business --> Repo["Repository"]
    Repo --> Database[("Base du service")]
    Business -.->|"Appel HTTP si nécessaire"| Other["Autre service"]
```

Le frontend regroupe les pages par rôle et réutilise des composants partagés. La gateway ne remplace pas les règles métier des services.

## Communications

Les routes de la gateway sont définies dans `gateway-service/backend/src/main/resources/application.yml`.

| Chemin | Destination |
| --- | --- |
| `/api/v1/auth/**`, `/api/v1/users/**` | Auth |
| `/api/v1/admin/**`, `/uploads/**` | Admin |
| `/api/v1/skills/**`, `/api/v1/students/**` | Student |
| `/api/v1/projects/**`, `/api/v1/modules/**` | Prof |
| `/api/v1/chat/**`, `/ws/chat/**` | Chat |

La gateway route aussi des chemins internes utilisés pour les échanges entre services. Par exemple, l'administration fait appel aux services de comptes et de données académiques. La messagerie consulte les services concernés pour déterminer le contexte d'une conversation.

## Exemple du suivi d'un projet

```mermaid
sequenceDiagram
    actor E as Étudiant
    participant R as React
    participant G as Gateway
    participant S as Student
    participant P as Prof
    E->>R: Consulter son équipe
    R->>G: Demande HTTP
    G->>S: Transmettre la demande
    S->>P: Consulter le projet si nécessaire
    P-->>S: Informations du projet
    S-->>G: Données de l'équipe
    G-->>R: Réponse
    R-->>E: Afficher le suivi
```

Cet exemple illustre le chemin des échanges. Les appels précis dépendent de l'opération demandée.

## Environnement local

Le frontend utilise `http://localhost:8080/api/v1` par défaut. Les adresses des backends sont déclarées dans la configuration de la gateway. Les paramètres de connexion aux bases se trouvent dans les fichiers de configuration de chaque service et peuvent être fournis par des variables d'environnement.

Le démarrage complet est décrit dans le [README](README.md). Le script `scripts/dev-up.sh` utilise une base locale sur le port 3307 et lance les six backends ainsi que Vite.

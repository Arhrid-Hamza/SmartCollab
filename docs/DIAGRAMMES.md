# Diagrammes de l'application EMSICollab

Ces diagrammes décrivent le monorepo actuel. Les vues métier simplifient certains attributs pour garder les relations lisibles.

## 1. Architecture globale

```mermaid
flowchart TB
    U["Étudiant · Professeur · Administrateur"] --> UI["React / Vite :5173"]
    UI --> GW["Spring Cloud Gateway :8080"]
    subgraph Services["Services Spring Boot"]
        A["Auth :8081"]
        B["Admin :8084"]
        S["Student :8086"]
        P["Prof :8087"]
        C["Chat :8088"]
    end
    GW --> A
    GW --> B
    GW --> S
    GW --> P
    GW -->|REST et WebSocket| C
    A --> DA[("auth_db")]
    B --> DB[("admin_db")]
    S --> DS[("student_db")]
    P --> DP[("prof_db")]
    C --> DC[("chat_db")]
    B -.->|Comptes| A
    S -.->|Contexte du projet| P
    C -.->|Contexte des échanges| S
    C -.-> P
```

Les flèches pleines représentent les accès principaux. Les pointillés illustrent des échanges entre services. Les bases peuvent partager une instance MariaDB en développement.

## 2. Déploiement local

```mermaid
flowchart LR
    Browser["Navigateur"] --> Vite["Vite :5173"]
    subgraph Host["Machine de développement"]
        Vite --> Gateway["Gateway :8080"]
        Gateway --> Java["Processus Java 21\nAuth · Admin · Student · Prof · Chat"]
        subgraph Docker["Docker Compose"]
            Maria["MariaDB :3307 avec le script de démarrage"]
            Php["phpMyAdmin :8085"] --> Maria
        end
        Java --> Maria
    end
```

Le frontend et les services Java tournent sur la machine hôte. Docker Compose démarre MariaDB et phpMyAdmin. Le port 3307 correspond à la configuration de `scripts/dev-up.sh`.

## 3. Cas d'utilisation

```mermaid
flowchart LR
    E["Étudiant"]
    P["Professeur"]
    A["Administrateur"]
    subgraph App["EMSICollab"]
        Login(["Se connecter"])
        Profil(["Gérer son profil"])
        Skills(["Renseigner ses compétences"])
        Browse(["Consulter les sujets"])
        Team(["Constituer une équipe"])
        Apply(["Déposer une candidature"])
        Track(["Suivre les tâches"])
        Publish(["Publier un sujet"])
        Review(["Examiner les candidatures"])
        Resources(["Partager des ressources"])
        Accounts(["Gérer les comptes et campus"])
        Chat(["Échanger des messages"])
    end
    E --> Login
    E --> Profil
    E --> Skills
    E --> Browse
    E --> Team
    E --> Apply
    E --> Track
    E --> Chat
    P --> Login
    P --> Publish
    P --> Review
    P --> Track
    P --> Resources
    P --> Chat
    A --> Login
    A --> Accounts
```

Cette vue présente les principales actions par acteur. Les formes arrondies représentent les cas d'utilisation.

La [source UML PlantUML](cas-utilisation.puml) fournit également cette vue avec les acteurs et la frontière du système.

## 4. Classes du domaine

```mermaid
classDiagram
    class User {
        UUID id
        String email
        Role role
    }
    class Skill {
        UUID id
        String name
        String category
    }
    class UserSkill {
        Integer proficiencyLevel
        Decimal yearsOfExperience
    }
    class Project {
        UUID id
        String title
        ProjectStatus status
        UUID professorId
    }
    class ProjectRequirement {
        UUID skillId
        int minimumLevel
        Decimal weight
        boolean mandatory
    }
    class ProjectMilestone {
        UUID id
        String title
        int position
    }
    class ProjectApplication {
        UUID id
        UUID applicantId
        ApplicationStatus status
    }
    class ProjectTeam {
        UUID id
        UUID projectId
        UUID leaderId
        String name
    }
    class ProjectTeamMember {
        UUID teamId
        UUID userId
    }
    class TeamTask {
        UUID teamId
        UUID userId
        String title
        String status
    }
    class TeamMiniTask {
        Long id
        String title
        String status
    }
    class ChatMessage {
        UUID id
        UUID projectId
        UUID teamId
        UUID senderId
        String content
    }
    User "1" --> "0..*" UserSkill : déclare
    UserSkill "0..*" --> "1" Skill : concerne
    User "1" --> "0..*" Project : référence professeur
    Project "1" *-- "0..*" ProjectRequirement
    Project "1" *-- "0..*" ProjectMilestone
    Project "1" *-- "0..*" ProjectApplication
    Project "1" --> "0..*" ProjectTeam : référence projet
    ProjectTeam "1" --> "0..*" ProjectTeamMember
    ProjectTeam "1" --> "0..*" TeamTask
    TeamTask "1" --> "0..*" TeamMiniTask : tâches associées
    ProjectTeam "1" --> "0..*" ChatMessage : contexte
    User "1" --> "0..*" ProjectTeamMember : référence utilisateur
```

Les relations entre services représentent des références par identifiant. Elles ne constituent pas des associations JPA entre bases. Les associations de projet vers exigences, jalons et candidatures sont locales au service professeur.

## 5. Séquence de candidature

```mermaid
sequenceDiagram
    actor E as Étudiant
    participant UI as React
    participant G as Gateway
    participant S as Student
    participant P as Prof
    E->>UI: Préparer une équipe
    UI->>G: Enregistrer l'équipe
    G->>S: Transmettre
    S-->>G: Équipe enregistrée
    G-->>UI: Résultat
    E->>UI: Déposer la candidature
    UI->>G: Envoyer la candidature
    G->>P: Transmettre au service projet
    P-->>G: Candidature créée
    G-->>UI: Statut de la candidature
    UI-->>E: Afficher le résultat
```

La séquence résume le parcours de dépôt. Les vérifications et échanges supplémentaires dépendent de l'état de l'équipe et du sujet.

## 6. Séquence de messagerie

```mermaid
sequenceDiagram
    actor E as Participant
    participant UI as React
    participant G as Gateway
    participant C as Chat
    participant DB as chat_db
    E->>UI: Saisir un message
    UI->>G: Envoyer le message
    G->>C: Transmettre
    C->>DB: Enregistrer
    DB-->>C: Message enregistré
    C-->>G: Réponse
    G-->>UI: Confirmation
    C-->>G: Événement WebSocket
    G-->>UI: Mise à jour en temps réel
```

Les échanges utilisent les routes de messagerie et la connexion WebSocket pour diffuser les mises à jour.

## 7. Activité de constitution d'équipe

```mermaid
flowchart TD
    Start([Début]) --> Select["Choisir un sujet"]
    Select --> Create["Créer une équipe"]
    Create --> Members["Ajouter les membres"]
    Members --> Check{"Équipe conforme aux contraintes ?"}
    Check -->|Non| Adjust["Ajuster les membres"]
    Adjust --> Members
    Check -->|Oui| Submit["Déposer la candidature"]
    Submit --> Review["Examen par le professeur"]
    Review --> Decision{"Décision"}
    Decision -->|Approuvée| Follow["Suivre les tâches"]
    Decision -->|Refusée| End([Fin du parcours])
    Follow --> End
```

Ce parcours fonctionnel synthétise les étapes de constitution et de validation d'une équipe.

## 8. États d'un projet

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> PUBLISHED: Publication
    PUBLISHED --> ASSIGNED: Attribution
    ASSIGNED --> PUBLISHED: Retrait de la dernière candidature approuvée
    ASSIGNED --> COMPLETED: Avancement terminé
    DRAFT --> ARCHIVED: Archivage
    PUBLISHED --> ARCHIVED: Archivage
    ASSIGNED --> ARCHIVED: Archivage
    COMPLETED --> ARCHIVED: Archivage
```

Cette vue illustre les transitions usuelles. Le professeur dispose également d'opérations de changement de statut selon les règles du service.

## 9. Couches applicatives

```mermaid
flowchart TD
    UI["Présentation · React"] --> GW["Gateway"]
    GW --> Controller["Contrôleur Spring"]
    Controller --> Service["Service métier"]
    Service --> Repository["Repository Spring Data"]
    Repository --> DB[("Base du service")]
    Service -.->|Appel HTTP| Other["Service métier distant"]
```

Les contrôleurs reçoivent les demandes. Les services métier traitent les règles et utilisent les repositories pour accéder aux données.

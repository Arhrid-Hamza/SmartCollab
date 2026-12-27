# 🎓 EMSICollab — Plateforme Microservices Intelligente de Gestion de Projets Académiques, Sujets PFE & Matching de Compétences

[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.3.4-brightgreen.svg)](https://spring.io/projects/spring-boot)
[![Spring Cloud](https://img.shields.io/badge/Spring%20Cloud-2023.0.3-blue.svg)](https://spring.io/projects/spring-cloud)
[![Java](https://img.shields.io/badge/Java-21-orange.svg)](https://www.oracle.com/java/)
[![React](https://img.shields.io/badge/React-18-61dafb.svg)](https://reactjs.org/)
[![MariaDB](https://img.shields.io/badge/MariaDB-10.11-003545)](https://mariadb.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4-38bdf8.svg)](https://tailwindcss.com/)
[![About EMSICollab](https://img.shields.io/badge/Docs-About%20EMSICollab-8a2be2.svg)](ABOUT.md)

---

## 📑 Sommaire

1. [Vue d'Ensemble & Vision du Projet](#-1-vue-densemble--vision-du-projet)
2. [Architecture Microservices & Stack Technique](#-2-architecture-microservices--stack-technique)
3. [Entités & Modèle de Données Détaillé (ERD)](#-3-entités--modèle-de-données-détaillé-erd)
4. [Diagramme des Cas d'Utilisation UML (Use Cases)](#-4-diagramme-des-cas-dutilisation-uml-use-cases)
5. [Moteur Algorithmique de Matching & Recommandation](#-5-moteur-algorithmique-de-matching--recommandation)
6. [Spécification Complète des Dashboards par Rôle](#-6-spécification-complète-des-dashboards-par-rôle)
   - [6.1 Dashboard Étudiant (Student)](#61-dashboard-étudiant-student)
   - [6.2 Dashboard Professeur (Professor)](#62-dashboard-professeur-professor)
   - [6.3 Dashboard Administrateur (Admin)](#63-dashboard-administrateur-admin)
7. [Diagrammes de Séquence & Cycles de Vie](#-7-diagrammes-de-séquence--cycles-de-vie)
8. [Contrats d'APIs & Endpoints REST](#-8-contrats-dapis--endpoints-rest)
9. [Architecture Monorepo & Stratégie Git](#-9-architecture-monorepo--stratégie-git)
10. [Guide du Développeur & État d'Avancement des Pôles](#-10-guide-du-développeur--état-davancement-des-pôles)
11. [Installation, Démarrage Rapide & Comptes de Démonstration](#-11-installation-démarrage-rapide--comptes-de-démonstration)

---

## 🌟 1. Vue d'Ensemble & Vision du Projet

**EMSICollab** est une plateforme académique cloud-native spécialement conçue pour l'**École Marocaine des Sciences de l'Ingénieur (EMSI)**, orchestrant la gestion des **Sujets PFE (Projets de Fin d'Études)** et **Projets Académiques Complexes**, en s'appuyant sur un moteur algorithmique d'adéquation et de recommandation de compétences.

### Problématique Résolue :
Dans les cursus d'ingénierie et d'informatique :
1. **Attribution et choix des sujets PFE** : Les étudiants ont souvent du mal à identifier les sujets PFE qui correspondent précisément à leurs compétences réelles et à leurs aspirations professionnelles. De leur côté, les professeurs reçoivent des candidatures inadéquates nécessitant un tri manuel fastidieux.
2. **Constitution inefficace ou déséquilibrée des équipes** : Pour les projets menés en binôme ou en groupe, les étudiants s'associent généralement par affinité, conduisant à des équipes déséquilibrées (ex: 4 profils backend sans compétences frontend ou DevOps), sources de retards et d'échecs.

### Solution EMSICollab :
- **Profilage fin des compétences** : Chaque étudiant déclare ses compétences techniques avec un niveau d'expertise (1 à 5) et ses années d'expérience, visualisées sous forme de Radar d'expertise.
- **Publication granulaire des sujets PFE & Projets** : Les enseignants publient des sujets de projets (individuels `min=1` ou en équipe `min=2..4`) avec une description détaillée et des exigences technologiques précises (niveaux requis, pondérations $w_i$, compétences obligatoires/veto).
- **Moteur de recommandation PFE personnalisé pour chaque étudiant** : L'étudiant dispose d'un flux personnalisé de sujets PFE classés par score de compatibilité décroissant (ex: *95% Match*), avec mise en évidence des prérequis satisfaits et des compétences manquantes.
- **Moteur d'adéquation pondérée d'équipe (Skills Compatibility Engine)** : Évaluation automatique et en temps réel de l'adéquation d'une équipe avec un sujet, alertes sur les compétences manquantes et recommandations de coéquipiers.
- **Gestion du cycle de vie complet** : De la publication du PFE, la recommandation, la postulation, jusqu'à la revue et la validation par l'enseignant.

---

## 🏛️ 2. Architecture Microservices & Stack Technique

### Diagramme d'Architecture Globale

```mermaid
flowchart TB
    FE["Frontend React 18 + Vite :5173"] -->|REST /api/v1 et WebSocket /ws/chat| GW["gateway-service :8080"]
    GW --> AUTH["auth-service :8081"]
    GW --> ADM["admin-service :8084"]
    GW --> STU["student-service :8086"]
    GW --> PROF["prof-service :8087"]
    GW --> CHAT["chat-service :8088"]
    AUTH --> A[(auth_db)]
    ADM --> B[(admin_db)]
    STU --> C[(student_db)]
    PROF --> D[(prof_db)]
    CHAT --> E[(chat_db)]
```

### Communication entre services (REST synchrone)

```mermaid
flowchart LR
    ADM[admin] --> AUTH[auth]
    ADM --> STU[student]
    ADM --> PROF[prof]
    STU --> AUTH
    STU --> PROF
    PROF --> AUTH
    PROF --> STU
    CHAT[chat] --> AUTH
    CHAT --> STU
    CHAT --> PROF
```

### Inventaire des Services et Composants

| Composant | Port | Base | Rôle |
|---|---|---|---|
| frontend | 5173 | | Interface unique (étudiant, professeur, admin) |
| gateway-service | 8080 | | Point d'entrée, routage, CORS |
| auth-service | 8081 | auth_db | Authentification, utilisateurs, rôles |
| admin-service | 8084 | admin_db | Gestion des comptes, journal d'audit |
| student-service | 8086 | student_db | Compétences, équipes, tâches |
| prof-service | 8087 | prof_db | Projets, candidatures, supports de cours |
| chat-service | 8088 | chat_db | Messagerie, Campus Feed, sondages, Idea Box |

Stack : Java 21, Spring Boot 3.3.4, Spring Cloud Gateway 2023.0.3, React 18, Tailwind 3.4, MariaDB 10.11 (Docker ou XAMPP, port 3306), phpMyAdmin (8085).

---

## 🗄️ 3. Entités & Modèle de Données Détaillé (ERD)

### Diagramme Entité-Association Global (ERD)

Une base par service : les liens entre services sont de simples identifiants, sans clé étrangère.

#### auth_db et admin_db

```mermaid
erDiagram
    users {
        uuid id PK
        string email
        string role
        string campus
        string filiere
        string niveau
        string groupe
    }
    admin_audit_log {
        uuid id PK
        string adminEmail
        string action
        uuid targetId
    }
```

#### student_db

```mermaid
erDiagram
    skills ||--o{ user_skills : "evaluee"
    project_teams ||--o{ project_team_members : "compose"
    project_teams ||--o{ team_tasks : "contient"
    team_tasks ||--o{ team_mini_tasks : "decoupee"
    module_visits {
        uuid userId
        uuid professorId
        string module
    }
```

#### prof_db

```mermaid
erDiagram
    projects ||--o{ project_requirements : "exige"
    projects ||--o{ project_milestones : "jalonne"
    projects ||--o{ project_applications : "recoit"
    projects ||--o{ project_visits : "consulte"
    module_materials {
        uuid professorId
        string moduleName
    }
```

#### chat_db

```mermaid
erDiagram
    pulse_posts ||--o| pulse_files : "joint"
    pulse_polls ||--o{ pulse_votes : "recoit"
    pulse_profiles ||--o{ pulse_posts : "publie"
    chat_messages {
        uuid id PK
        uuid projectId
        uuid teamId
        uuid senderId
    }
```

`pulse_posts` contient à la fois les publications (`status` nul) et les idées (`status` renseigné), avec leurs J'aime et commentaires.

---

## 🎯 4. Diagramme des Cas d'Utilisation UML (Use Cases)

### Diagramme de Cas d'Utilisation Global

```mermaid
flowchart LR
    S([Étudiant])
    P([Professeur])
    A([Admin])
    CA([Admin campus])
    S --> S1[Compétences, équipes et tâches]
    S --> S2[Candidater à un projet]
    S --> S3[Proposer, aimer et commenter des idées]
    S --> CH[Chat de projet]
    P --> P1[Gérer projets et supports]
    P --> P2[Décider des candidatures]
    P --> CH
    A --> A1[Gérer les comptes]
    CA --> C1[Publier annonces et sondages]
    CA --> C2[Changer le statut des idées]
```

---

## ⚙️ 5. Moteur Algorithmique de Matching & Recommandation

Le cœur d'innovation d'EMSICollab repose sur le composant **`SkillMatchingEngine`**, capable d'opérer aussi bien à l'échelle **collective (Équipe $\leftrightarrow$ Projet)** qu'à l'échelle **individuelle (Étudiant $\leftrightarrow$ Sujets PFE)**.

### 1. Calcul du Niveau d'Équipe pour une Compétence
Pour une compétence requise $s$, le niveau disponible au sein de l'équipe est déterminé par le niveau maximal détenu par l'un des membres de l'équipe :

$$L_{team}(s) = \max_{m \in \text{Membres}} \left( \text{Niveau}(m, s) \right)$$

*Remarque : Si aucun membre de l'équipe ne possède cette compétence, $L_{team}(s) = 0$.*

### 2. Calcul du Ratio de Satisfaction
Pour chaque compétence requise $s_i$ exigeant un niveau minimum $L_{req}(s_i)$ :

$$\text{Ratio}(s_i) = \min\left(1.0, \frac{L_{team}(s_i)}{L_{req}(s_i)}\right)$$

### 3. Calcul du Score Global Pondéré
Le score global d'adéquation (exprimé en pourcentage de 0 à 100) est la moyenne pondérée par les poids $w_i$ des exigences du projet :

$$\text{Score Global} = \frac{\sum_{i=1}^{n} w_i \times \text{Ratio}(s_i)}{\sum_{i=1}^{n} w_i} \times 100$$

### 4. Règle de Veto et Classification des Candidatures

```text
┌────────────────────────────────────────────────────────────────────────┐
│                        ÉVALUATION DE COMPATIBILITÉ                     │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                  Y a-t-il une compétence obligatoire    
                  (isMandatory = true) avec L_disponible < L_req ?
                                    │
                   ┌────────────────┴────────────────┐
                 OUI                                NON
                   │                                 │
                   ▼                                 ▼
      [BLOCKED_MANDATORY_MISSING]        Évaluation selon le Score :
      - Statut non éligible / bloqué     - Score >= 85% : [EXCELLENT] (Idéal / Fortement recommandé)
      - Liste explicite des manques      - Score >= 70% : [GOOD] (Équilibré / Recommandé)
      - Suggestion de profils à recruter - Score >= 50% : [MODERATE] (Moyen)
                                         - Score <  50% : [INSUFFICIENT] (Inadéquat)
```

### 5. Recommandation Personnalisée de Sujets PFE pour chaque Étudiant

Pour orienter un étudiant vers les sujets PFE les plus pertinents par rapport à son profil, le moteur applique l'algorithme sur l'ensemble des sujets PFE publiés (`status = 'PUBLISHED'`) :

1. **Niveau individuel de l'étudiant** :
   $$L_{student}(s) = \text{Niveau}(\text{étudiant}, s) \quad (\text{0 si non déclarée})$$

2. **Ratio de couverture individuel** :
   $$\text{Ratio}_{student}(s_i) = \min\left(1.0, \frac{L_{student}(s_i)}{L_{req}(s_i)}\right)$$

3. **Score de Match PFE** :
   $$\text{Score}_{PFE}(\text{étudiant}, \text{projet}) = \frac{\sum_{i=1}^{n} w_i \times \text{Ratio}_{student}(s_i)}{\sum_{i=1}^{n} w_i} \times 100$$

4. **Génération du Feed de Recommandations** :
   - Requête via l'endpoint Gateway : `GET /api/v1/matching/recommendations/students/{studentId}`.
   - Tri automatique de la collection par `Score_PFE` décroissant.
   - Présentation à l'étudiant des sujets avec mise en évidence des technologies maîtrisées (badges verts) et des technologies à acquérir ou bloquantes (badges ambrés/rouges).

---

## 🖥️ 6. Spécification Complète des Dashboards par Rôle

Chaque utilisateur accède à un espace personnalisé selon son rôle JWT (`STUDENT`, `PROFESSOR`, `ADMIN`).

```mermaid
flowchart TD
    L[Connexion] --> R{Rôle}
    R -->|STUDENT| S[Dashboard Étudiant]
    R -->|PROFESSOR| P[Dashboard Professeur]
    R -->|ADMIN ou CAMPUS_ADMIN| A[Dashboard Admin]
```

---

### 6.1 Dashboard Étudiant (Student)

L'espace de l'étudiant est centré sur la valorisation de son profil, la découverte personnalisée de sujets PFE adaptés à ses compétences, et la formation éventuelle d'équipes.

#### Composants Clés & Fonctionnalités :
1. **Fiche Profil & Compétences Personnelles** :
   - Déclaration et mise à jour de ses compétences parmi le catalogue standardisé.
   - Pour chaque compétence : choix du niveau d'expertise (étoiles de 1 à 5) et années de pratique.
   - Visualisation sous forme de **Diagramme Radar** mettant en valeur ses forces (ex: Backend 5/5, DevOps 4/5).
   - Bio et numéro d'étudiant (`student_identifier`).

2. **Feed Intelligent de Recommandations PFE & Sujets** :
   - Flux automatisé classant tous les sujets PFE publiés par les enseignants selon le **Score d'Adéquation Individuel** de l'étudiant.
   - Badge d'affinité instantané sur chaque carte de sujet : **⭐ 95% Match**, **👍 80% Match**, etc.
   - Décomposition visuelle des exigences : technologies maîtrisées (badges verts), niveau partiel (badges jaunes), et compétences manquantes ou critères veto (badges rouges).
   - Bouton de candidature directe pour les sujets PFE individuels (`min_team_size = 1`).

3. **Espace « Mon Équipe » & Binômes** :
   - **Mode Leader** : Créer une équipe, choisir le nom, rechercher des camarades par email ou nom, envoyer des invitations, désigner les rôles (`LEADER`, `MEMBER`).
   - **Mode Membre** : Consulter son équipe active, voir les autres membres et leurs compétences combinées.
   - **Matrice des Compétences d'Équipe** : Tableau croisé récapitulant les forces du groupe et identifiant les points faibles (lacunes en UI, en déploiement, etc.).

4. **Catalogue des Projets & Matching Studio d'Équipe** :
   - Liste des projets collaboratifs avec filtres par technologie ou professeur.
   - **Simulateur de Matching en temps réel** : L'étudiant sélectionne son équipe et un projet :
     - Affichage du Score Global (% de compatibilité).
     - Badge visuel : `EXCELLENT`, `GOOD`, `MODERATE` ou `BLOCKED`.
     - Tableau détaillé compétence par compétence : Niveau de l'équipe vs Niveau exigé par le professeur, coefficient de poids, indicateur de veto.
     - **Assistant de recrutement prédictif** : Si une compétence obligatoire manque, le studio suggère le profil type à recruter pour débloquer la candidature.

5. **Suivi des Candidatures** :
   - Statut des candidatures individuelles ou d'équipe (`EN ATTENTE`, `APPROUVÉE`, `REFUSÉE`).
   - Consultation des retours ou remarques du professeur encadrant.

---

### 6.2 Dashboard Professeur (Professor)

L'espace du professeur lui permet de déposer ses sujets PFE et projets académiques, de formaliser avec précision ses attentes technologiques et de sélectionner les candidats les plus compétents de manière objective.

#### Composants Clés & Fonctionnalités :
1. **Atelier de Conception de Sujets PFE & Projets (Project Studio)** :
   - Formulaire de création : Titre du sujet, description détaillée, contexte et livrables attendus, année académique, date limite de candidature.
   - Définition du format et des quotas : Sujet PFE individuel (`min_team_size = 1, max_team_size = 1`) ou projet en groupe (`min = 2, max = 4`).
   - **Éditeur d'Exigences Techniques Avancées** :
     - Sélection des technologies souhaitées depuis le catalogue de compétences.
     - Définition du niveau minimum requis (1 à 5).
     - Définition de la pondération (ex: `1.0` pour la technologie centrale du PFE, `0.5` pour un outil d'accompagnement).
     - Bascule **Critère Obligatoire (Veto)** : activation pour bloquer les candidatures ne disposant pas du niveau minimum exigé.
   - Enregistrement en brouillon (`DRAFT`) ou publication immédiate (`PUBLISHED`).

2. **Tableau de Bord des Candidatures & Sélection** :
   - Vue tabulaire et Kanban des candidatures d'étudiants (pour les PFE) ou des équipes (pour les projets de groupe).
   - Classement automatique des candidats par **Score de Matching décroissant**.
   - Alerte visuelle immédiate sur les candidatures bloquées par veto (`BLOCKED_MANDATORY_MISSING`) avec mise en évidence des lacunes.
   - Vue détaillée du profil de l'étudiant candidat (compétences, niveau, bio) ou de la composition du binôme/groupe.

3. **Centre de Décision & Validation** :
   - Boutons d'action rapide : **Valider la candidature (`APPROVE`)** ou **Refuser (`REJECT`)**.
   - En cas d'approbation : clôture automatique ou décrémentation des places disponibles sur le sujet, et notification instantanée.
   - Export récapitulatif des attributions de sujets PFE (CSV / PDF).

---

### 6.3 Dashboard Administrateur (Admin)

L'espace administrateur assure la gouvernance de la plateforme, la gestion des référentiels, la sécurité et le monitoring des flux système.

#### Composants Clés & Fonctionnalités :
1. **Indicateurs Clés & Statistiques Générales (KPIs)** :
   - Nombre total d'étudiants inscrits, de professeurs actifs et de projets publiés.
   - Nombre d'équipes formées et pourcentage d'étudiants ayant trouvé une équipe complète.
   - Taux moyen d'adéquation des équipes (score moyen de matching).
   - Graphique de répartition des compétences les plus demandées vs les plus disponibles sur le campus.

2. **Gestion des Utilisateurs & Attribution des Rôles** :
   - Annuaire complet avec recherche textuelle et filtrage par rôle (`STUDENT`, `PROFESSOR`, `ADMIN`).
   - Création manuelle d'utilisateurs ou import massif d'étudiants via fichier CSV/Excel.
   - Modification des rôles, réinitialisation de mots de passe et désactivation de comptes.

3. **Gouvernance du Catalogue des Compétences (Taxonomie)** :
   - Ajout, modification et archivage des compétences disponibles sur la plateforme.
   - Organisation par catégories (`BACKEND`, `FRONTEND`, `DEVOPS`, `DATA_AI`, `MOBILE`, `METHODOLOGY`).
   - Normalisation des intitulés pour éviter les doublons (ex: regrouper `React` et `ReactJS`).

4. **Monitoring & Santé de l'Écosystème Microservices** :
   - État de santé des instances enregistrées sur Eureka (`UP` / `DOWN`).
   - Surveillance de l’état des bases MariaDB (une par service).

---

## 🔄 7. Diagrammes de Séquence & Cycles de Vie

### Diagramme de Séquence : candidature à un projet

```mermaid
sequenceDiagram
    actor E as Étudiant
    actor P as Professeur
    participant G as gateway
    participant PS as prof-service
    E->>G: POST /api/v1/projects/{id}/applications
    G->>PS: routage
    PS-->>E: candidature PENDING
    P->>G: PATCH /api/v1/projects/applications/{id}/decision
    G->>PS: routage
    alt acceptée
        PS-->>P: APPROVED
    else refusée
        PS-->>P: REJECTED
    end
```

### Diagramme d'États

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> PUBLISHED
    PUBLISHED --> ASSIGNED
    ASSIGNED --> PUBLISHED : aucune équipe active
    ASSIGNED --> COMPLETED
    COMPLETED --> ARCHIVED
```

```mermaid
stateDiagram-v2
    [*] --> PAS_ENCORE
    PAS_ENCORE --> EN_COURS
    EN_COURS --> FINI
```

---

## 📡 8. Contrats d'APIs & Endpoints REST

Toutes les requêtes passent par l'API Gateway sur le port **`8080`**.

### 1. Service d'Authentification & Utilisateurs (`auth-service`)

| Méthode | Endpoint Gateway | Rôle Minimum | Description | Corps de Requête / Réponse Clé |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/login` | Public | Connexion et obtention du JWT | Req: `{ email, password }`<br>Res: `{ token, user: { id, email, role, ... } }` |
| `GET` | `/api/v1/users/me` | Authentifié | Profil de l'utilisateur connecté | En-tête : `Authorization: Bearer <token>` |
| `GET` | `/api/v1/users/{id}` | `PROFESSOR`, `ADMIN` ou propriétaire | Profil détaillé d'un utilisateur | Res: `UserDto` |
| `GET` | `/api/v1/users/students` | Authentifié | Liste minimale des étudiants pour composer une équipe | Res: `{ id, firstName, lastName, studentIdentifier }[]` |
| `GET` | `/api/v1/skills` | Public / Auth | Catalogue global des compétences | Res: `List<SkillDto>` |
| `POST` | `/api/v1/skills` | `ADMIN` | Ajout d'une nouvelle compétence | Req: `{ name, category, description }` |

### 2. Service de Gestion des Projets (`project-service`)

| Méthode | Endpoint Gateway | Rôle Minimum | Description | Corps de Requête / Réponse Clé |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/projects/mine` | `PROFESSOR` | Projets du professeur connecté | Res: `List<ProjectDto>` (avec `requirements[]`) |
| `GET` | `/api/v1/projects/published` | Authentifié | Catalogue des sujets publiés | Res: `List<ProjectDto>` (avec `requirements[]`) |
| `POST` | `/api/v1/projects` | `PROFESSOR` | Création d'un projet ou sujet PFE | Req: titre, description, quota, année, échéance, `requirements[]` |
| `PUT` | `/api/v1/projects/{id}` | `PROFESSOR` propriétaire | Modification du projet et de ses exigences | Même corps que `POST` |
| `PATCH` | `/api/v1/projects/{id}/status` | `PROFESSOR` propriétaire | Publication, attribution, archivage ou mise à jour du statut | Req: `{ status }` |
| `DELETE` | `/api/v1/projects/{id}` | `PROFESSOR` propriétaire | Suppression du projet | `204 No Content` |
| `POST` | `/api/v1/projects/{id}/applications` | `STUDENT` | Dépôt individuel ou d'équipe; vérifie les membres et les tailles requises | Req: `{ teamName, memberIds[] }` |
| `GET` | `/api/v1/projects/applications/mine` | `STUDENT` | Suivi des candidatures et décisions | Res: `List<ApplicationDto>` |
| `GET` | `/api/v1/projects/{id}/applications` | `PROFESSOR` propriétaire | Candidatures du sujet | Res: `List<ApplicationDto>` |
| `PATCH` | `/api/v1/projects/applications/{id}/decision` | `PROFESSOR` propriétaire | Approbation ou refus avec motif; l'approbation attribue le sujet | Req: `{ status: APPROVED\|REJECTED, note }` |

Le tableau de bord calcule le score pondéré à partir des compétences déclarées. Le niveau d'équipe est le meilleur niveau de chaque membre pour une compétence. Si une exigence obligatoire manque, la candidature est marquée `BLOCKED_MANDATORY_MISSING` dans le tableau et ne peut pas être approuvée. Les exports offrent CSV et impression du récapitulatif (enregistrement PDF via la boîte de dialogue d'impression).

### 3. Service d'Équipes & Matching (`team-matching-service`)

| Méthode | Endpoint Gateway | Rôle Minimum | Description | Corps de Requête / Réponse Clé |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/teams` | Authentifié | Liste de toutes les équipes | Res: `List<TeamDto>` |
| `GET` | `/api/v1/teams/{id}` | Authentifié | Détail d'une équipe et ses membres | Res: `TeamDto` (avec `members[]`) |
| `POST` | `/api/v1/teams` | `STUDENT` | Création d'une nouvelle équipe | Req: `{ name, projectId? }` |
| `POST` | `/api/v1/teams/{id}/members/{studentId}` | `STUDENT` | Ajout d'un étudiant dans l'équipe | Path params : `id`, `studentId` |
| `POST` | `/api/v1/matching/calculate` | Authentifié | Calcul d'affinité d'équipe | Query params: `teamId`, `projectId`<br>Res: `MatchResultDto` |
| `GET` | `/api/v1/matching/recommendations/students/{studentId}` | `STUDENT`, `PROFESSOR` | **Recommandation PFE :** Liste des sujets PFE classés par score de compatibilité pour l'étudiant | Res: `List<PfeRecommendationDto>` (project, score, mandatorySatisfied, breakdown) |
| `GET` | `/api/v1/matching/project/{projectId}` | `PROFESSOR`, `ADMIN` | Scores de toutes les équipes candidates | Res: `List<MatchingScore>` |

---

## 🌿 9. Architecture Monorepo & Stratégie Git

### Structure du Repository Monorepo

```text
SmartCollab/
├── frontend/
├── gateway-service/backend/
├── auth-service/backend/
├── admin-service/backend/
├── student-service/backend/
├── prof-service/backend/
├── chat-service/backend/
├── docker/
├── scripts/
└── pom.xml
```

```mermaid
flowchart LR
    F[branche feature] -->|pull request| M[main]
    M -->|git pull --rebase| F
```

---

## 👥 10. Guide du Développeur & État d'Avancement des Pôles

Le développement est articulé par pôle d'expertise technique dans les dossiers respectifs du monorepo.


### Matrice RACI des Chantiers Techniques

| Pôle / Dossier | Fonctionnalité Clé | Statut | Tâche & Fichiers Clés |
| :--- | :--- | :---: | :--- |
| **`frontend/`** | **Page de Login EMSI** | ✅ Réalisé | Interface de connexion moderne avec branding vert EMSI (`#15885a`), composant `EmsiBar` avec liens officiels, animation `FoldText` GSAP et validation `@emsi-edu.ma` (`frontend/src/pages/LoginPage.jsx`). |
| **`frontend/`** | **Session & Routes Protégées** | ✅ Réalisé | Contexte global `AuthContext`, stockage token JWT, Axios client (`frontend/src/api/client.js`) et redirection sécurisée (`ProtectedRoute.jsx`). |
| **`frontend/`** | **Dashboard Adaptatif** | ✅ Réalisé | Tableau de bord avec affichage conditionnel selon le rôle (`STUDENT`, `PROFESSOR`, `ADMIN`) et déconnexion sécurisée (`frontend/src/pages/DashboardPage.jsx`). |
| **`frontend/`** | **Profil & Radar Compétences** | ⏳ Prévu | Formulaire de profil étudiant avec sliders d'expertise (1 à 5) et visualisation Radar (`ProfilePage.jsx`). |
| **`frontend/`** | **Studio PFE & Matching UI** | ⏳ Prévu | Interface professeur de publication de sujets avec veto et tableau de bord de matching pour étudiants (`ProfessorStudioPage.jsx`, `TeamsPage.jsx`). |
| **`backend/`** | **Authentification & Sécurité** | ✅ Réalisé | Endpoints `/api/v1/auth/login`, `/register`, filtres `JwtAuthFilter`, hachage BCrypt (`backend/auth-service`). |
| **`backend/`** | **Profils & Compétences** | ✅ Réalisé | CRUD compétences `/api/v1/skills`, gestion des compétences utilisateur `/api/v1/users/me` et seed automatique (`DataInitializer.java`). |
| **`backend/`** | **Gestion des Sujets PFE** | ⏳ Prévu | Microservice `project-service` pour la création, publication et cycle de vie des sujets avec contraintes de taille d'équipe. |
| **`backend/`** | **Moteur de Matching** | ⏳ Prévu | Microservice `team-matching-service` intégrant `SkillMatchingEngine`, règles de veto et flux de recommandation PFE. |
| **`docker/`** | **Bases PostgreSQL Isolées** | ✅ Réalisé | 3 conteneurs PostgreSQL indépendants (`auth_db` :5431, `project_db` :5433, `team_matching_db` :5434) avec script `01-auth-init.sql`. |
| **`docker/`** | **Messagerie Kafka KRaft** | ⏳ Prévu | Configuration et activation du broker Kafka sans ZooKeeper pour la communication événementielle. |

---

## 🚀 11. Installation, Démarrage Rapide & Comptes de Démonstration

### Prérequis Système
- **Java** : JDK 21 LTS
- **Maven** : Version 3.9+
- **Node.js** : Version 20+ et `npm`
- **Docker** : Docker Desktop / Docker Engine avec plugin Docker Compose

---

### Étape 1 : Démarrage des Bases de Données via Docker

Démarrez les conteneurs PostgreSQL indépendants depuis la racine du projet :
```bash
docker compose -f docker/docker-compose.yml up -d
```

*Vérifiez que les 3 conteneurs de persistance sont bien actifs :*
```bash
docker compose -f docker/docker-compose.yml ps
```

---

### Étape 2 : Lancement du Microservice Backend (`auth-service`)

Vous pouvez lancer le service d'authentification directement via Maven :

```bash
mvn spring-boot:run -f backend/auth-service/pom.xml
```

*Ou compiler l'ensemble des modules Maven puis exécuter le JAR :*
```bash
mvn clean package -DskipTests -f backend/pom.xml
java -jar backend/auth-service/target/auth-service-1.0.0-SNAPSHOT.jar
```

Le microservice démarre sur le port **`8081`** et se connecte automatiquement à la base `auth_db` (`localhost:5431`). Au premier démarrage, le composant `DataInitializer` injecte automatiquement le catalogue des 8 compétences clés et les comptes de test.

---

### Étape 3 : Lancement de l'Application Frontend React

Dans un second terminal :
```bash
cd frontend
npm install
npm run dev
```

L'application web est accessible sur : **[http://localhost:5173](http://localhost:5173)**.

---

### 🔑 Comptes de Démonstration Pré-configurés (`@emsi-edu.ma`)

Tous les comptes ci-dessous sont pré-initialisés dans la base `auth_db` avec leurs rôles respectifs :

| Rôle | Nom & Prénom | Email Institutionnel | Mot de Passe | Description & Droits d'Accès |
| :--- | :--- | :--- | :--- | :--- |
| 🎓 **Étudiant** | **Hamza Arhrid** | `student@emsi-edu.ma` | `Student123!` | Identifiant : `STU-2026-001`. Accès à l'espace étudiant ingénieur, radar de compétences, matching et recommandations de PFE. |
| 👨‍🏫 **Professeur** | **Karim Benali** | `prof@emsi-edu.ma` | `Prof123!` | Professeur en Génie Logiciel, responsable PFE. Accès à l'atelier de création de sujets et à la revue des candidatures. |
| 🛡️ **Administrateur** | **Admin EMSICollab** | `admin@emsi-edu.ma` | `Admin123!` | Superviseur global de la plateforme académique EMSI. Gestion des comptes utilisateurs et gouvernance des compétences. |

> 📌 **Note de Sécurité** : L'interface de connexion n'autorise que les adresses email se terminant par le domaine officiel **`@emsi-edu.ma`**.

---

> 💡 **Conseil pour l'équipe** : Le projet EMSICollab est géré en **Monorepo** sur la branche **`main`**. Référez-vous à la section [Guide du Développeur](#-10-guide-du-développeur--état-davancement-des-pôles) pour organiser vos contributions sur les dossiers respectifs (`frontend/`, `backend/`, `docker/`).

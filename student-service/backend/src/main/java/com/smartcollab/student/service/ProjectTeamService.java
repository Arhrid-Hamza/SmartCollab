package com.smartcollab.student.service;

import com.smartcollab.student.dto.ProjectTeamDto;
import com.smartcollab.student.dto.ProjectTeamRequest;
import com.smartcollab.student.dto.TeamSetupRequest;
import com.smartcollab.student.dto.TeamTaskDto;
import com.smartcollab.student.model.TeamTask;
import com.smartcollab.student.repository.TeamTaskRepository;
import com.smartcollab.student.model.ProjectTeam;
import com.smartcollab.student.model.ProjectTeamMember;
import com.smartcollab.student.repository.ProjectTeamMemberRepository;
import com.smartcollab.student.repository.ProjectTeamRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.client.RestClientResponseException;

import java.util.*;
import java.util.stream.Collectors;
import org.springframework.core.ParameterizedTypeReference;

/**
 * Groupes d'un projet. Tout est cloisonné par projet : les groupes d'un projet (donc d'un professeur)
 * n'apparaissent jamais dans un autre projet, et un nom de groupe peut être réutilisé d'un projet à l'autre.
 */
@Service
public class ProjectTeamService {

    private static final int MAX_MEMBERS = 20;
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(ProjectTeamService.class);

    private final ProjectTeamRepository teams;
    private final ProjectTeamMemberRepository members;
    private final TeamTaskRepository teamTasks;
    private final GithubRepoValidator githubValidator;
    private final String professorServiceUrl;
    private final String authServiceUrl;
    private final RestTemplate restTemplate = new RestTemplate();

    public ProjectTeamService(ProjectTeamRepository teams, ProjectTeamMemberRepository members,
                              TeamTaskRepository teamTasks, GithubRepoValidator githubValidator,
                              @Value("${services.prof-service.url:http://localhost:8087}") String professorServiceUrl,
                              @Value("${services.auth-service.url:http://localhost:8081}") String authServiceUrl) {
        this.teams = teams;
        this.members = members;
        this.teamTasks = teamTasks;
        this.githubValidator = githubValidator;
        this.professorServiceUrl = professorServiceUrl;
        this.authServiceUrl = authServiceUrl;
    }

    @Transactional(readOnly = true)
    public List<ProjectTeamDto> list(UUID projectId) {
        Map<UUID, List<UUID>> byTeam = members.findByProjectId(projectId).stream()
                .collect(Collectors.groupingBy(ProjectTeamMember::getTeamId, LinkedHashMap::new,
                        Collectors.mapping(ProjectTeamMember::getUserId, Collectors.toList())));
        return teams.findByProjectIdOrderByCreatedAtAsc(projectId).stream()
                .map(team -> toDto(team, byTeam.getOrDefault(team.getId(), List.of())))
                .toList();
    }

    /**
     * Groupes d'un projet vus par son professeur (propriétaire vérifié auprès de prof-service avec le même JWT).
     * Les groupes créés avant l'ajout des colonnes campus / année / groupe / projet sont complétés au passage.
     */
    @Transactional
    public List<ProjectTeamDto> listForProfessor(UUID projectId, String token) {
        verifyOwnership(projectId, token);
        Map<UUID, List<UUID>> byTeam = members.findByProjectId(projectId).stream()
                .collect(Collectors.groupingBy(ProjectTeamMember::getTeamId, LinkedHashMap::new,
                        Collectors.mapping(ProjectTeamMember::getUserId, Collectors.toList())));
        List<ProjectTeamDto> result = new ArrayList<>();
        for (ProjectTeam team : teams.findByProjectIdOrderByCreatedAtAsc(projectId)) {
            if (team.getCampus() == null || team.getNiveau() == null || team.getGroupe() == null || team.getProjectTitle() == null) {
                fillInfo(team, team.getCreatedBy(), token);
                teams.save(team);
            }
            if (team.getLeaderLastName() == null && team.getLeaderFirstName() == null) {
                fillLeader(team, token);
                teams.save(team);
            }
            result.add(toDto(team, byTeam.getOrDefault(team.getId(), List.of())));
        }
        return result;
    }

    @Transactional
    public ProjectTeamDto create(UUID projectId, UUID me, ProjectTeamRequest request, String token) {
        String name = request.name() == null ? "" : request.name().trim().replaceAll("\\s+", " ");
        if (name.length() < 2 || name.length() > 60) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le nom du groupe doit contenir entre 2 et 60 caractères.");
        }

        Set<UUID> wanted = new LinkedHashSet<>();
        wanted.add(me); // le créateur fait toujours partie du groupe
        if (request.memberIds() != null) {
            request.memberIds().stream().filter(Objects::nonNull).forEach(wanted::add);
        }
        if (wanted.size() > MAX_MEMBERS) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Trop d'étudiants dans ce groupe.");
        }

        UUID leader = request.leaderId() == null ? me : request.leaderId();
        if (!wanted.contains(leader)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le leader doit faire partie du groupe.");
        }

        purgeOrphanMembers(projectId);

        String key = name.toLowerCase(Locale.ROOT);
        if (teams.existsByProjectIdAndNameKey(projectId, key)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Le nom « " + name + " » est déjà utilisé dans ce projet.");
        }
        if (!members.findByProjectIdAndUserIdIn(projectId, wanted).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Un ou plusieurs étudiants ont déjà un groupe dans ce projet.");
        }

        try {
            ProjectTeam newTeam = new ProjectTeam(projectId, name, key, leader, me);
            fillInfo(newTeam, me, token); // campus / année / groupe de classe + nom du projet choisi
            fillLeader(newTeam, token);   // nom et prénom du leader
            ProjectTeam team = teams.saveAndFlush(newTeam);
            for (UUID userId : wanted) {
                members.save(new ProjectTeamMember(team.getId(), projectId, userId));
            }
            members.flush();
            return toDto(team, new ArrayList<>(wanted));
        } catch (DataIntegrityViolationException e) {
            log.warn("Création du groupe « {} » refusée par la base : {}", name, e.getMostSpecificCause().getMessage());
            // deux étudiants ont validé en même temps : les contraintes uniques de la base tranchent
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ce nom de groupe ou l'un des étudiants est déjà pris dans ce projet.");
        }
    }

    /** Vérifie un lien GitHub (format + dépôt public) sans rien enregistrer. Renvoie le lien canonique. */
    public String checkGithub(String url, UUID teamId) {
        return validatedGithub(url, teamId);
    }

    /** Lien valide (format + public) ET pas déjà utilisé par un autre groupe (tous projets confondus). */
    private String validatedGithub(String url, UUID teamId) {
        String canonical = githubValidator.validate(url);
        boolean taken = teamId == null
                ? teams.existsByGithubUrlIgnoreCase(canonical)
                : teams.existsByGithubUrlIgnoreCaseAndIdNot(canonical, teamId);
        if (taken) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ce lien GitHub est déjà utilisé par un autre groupe.");
        }
        return canonical;
    }

    /** Enregistre le lien GitHub du groupe. Seul le leader peut le faire ; le lien est revalidé côté serveur. */
    @Transactional
    public ProjectTeamDto saveGithub(UUID projectId, UUID teamId, UUID me, String url) {
        ProjectTeam team = teams.findById(teamId)
                .filter(t -> t.getProjectId().equals(projectId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Groupe introuvable."));
        if (!team.getLeaderId().equals(me)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul le leader peut renseigner le lien GitHub.");
        }
        team.setGithubUrl(validatedGithub(url, teamId));
        teams.save(team);
        List<UUID> memberIds = members.findByTeamId(teamId).stream().map(ProjectTeamMember::getUserId).toList();
        return toDto(team, memberIds);
    }

    /**
     * « Terminer » du leader : enregistre en une seule transaction le lien GitHub (revalidé : format + dépôt public)
     * et la répartition des tâches. Chaque tâche est donnée à un seul membre du groupe ; les tâches doivent faire
     * partie de celles définies par le professeur pour ce projet (quand prof-service répond).
     */
    @Transactional
    public ProjectTeamDto saveSetup(UUID projectId, UUID teamId, UUID me, TeamSetupRequest request, String token) {
        ProjectTeam team = teams.findById(teamId)
                .filter(t -> t.getProjectId().equals(projectId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Groupe introuvable."));
        if (!team.getLeaderId().equals(me)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul le leader peut terminer la configuration du groupe.");
        }
        String github = validatedGithub(request == null ? null : request.githubUrl(), teamId);

        List<UUID> memberIds = members.findByTeamId(teamId).stream().map(ProjectTeamMember::getUserId).toList();
        Optional<Set<String>> allowed = projectTasks(projectId, token);

        Set<String> seen = new HashSet<>();
        List<TeamTask> rows = new ArrayList<>();
        Set<UUID> usersDone = new HashSet<>();
        int position = 0;
        List<TeamSetupRequest.Assignment> assignments = request.assignments() == null ? List.of() : request.assignments();
        for (TeamSetupRequest.Assignment assignment : assignments) {
            if (assignment == null || assignment.userId() == null || !memberIds.contains(assignment.userId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Une tâche est attribuée à quelqu'un qui n'est pas dans le groupe.");
            }
            if (!usersDone.add(assignment.userId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Un membre apparaît plusieurs fois dans la répartition.");
            }
            if (assignment.tasks() == null || assignment.tasks().isEmpty()) continue;
            String[] names = userNames(assignment.userId(), team, token);
            for (String raw : assignment.tasks()) {
                String title = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
                if (title.isEmpty() || title.length() > 80) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Intitulé de tâche invalide.");
                }
                String key = title.toLowerCase(Locale.ROOT);
                if (!seen.add(key)) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La tâche « " + title + " » est attribuée plusieurs fois.");
                }
                if (allowed.isPresent() && !allowed.get().contains(key)) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La tâche « " + title + " » ne fait pas partie de ce projet.");
                }
                rows.add(new TeamTask(teamId, projectId, assignment.userId(), names[0], names[1], title, position++));
            }
        }
        if (rows.size() > 20) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Trop de tâches.");
        }

        teamTasks.deleteByTeamId(teamId);
        teamTasks.flush();
        teamTasks.saveAll(rows);
        team.setGithubUrl(github);
        teams.save(team);
        return toDto(team, memberIds);
    }

    /** Tâches du groupe, groupées par étudiant : chaque membre du groupe peut les consulter. */
    @Transactional(readOnly = true)
    public List<TeamTaskDto> tasksOf(UUID projectId, UUID teamId, UUID me) {
        ProjectTeam team = teams.findById(teamId)
                .filter(t -> t.getProjectId().equals(projectId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Groupe introuvable."));
        if (members.findByTeamId(teamId).stream().noneMatch(m -> m.getUserId().equals(me))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne faites pas partie de ce groupe.");
        }
        Map<UUID, TeamTaskDto> byUser = new LinkedHashMap<>();
        for (TeamTask task : teamTasks.findByTeamIdOrderByPositionAsc(team.getId())) {
            byUser.computeIfAbsent(task.getUserId(),
                    id -> new TeamTaskDto(id, task.getUserFirstName(), task.getUserLastName(), new ArrayList<>()))
                    .tasks().add(task.getTitle());
        }
        return new ArrayList<>(byUser.values());
    }

    /** Tâches définies par le professeur pour ce projet (en minuscules) ; vide si prof-service ne répond pas. */
    private Optional<Set<String>> projectTasks(UUID projectId, String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        HttpEntity<Void> entity = new HttpEntity<>(headers);
        for (String path : List.of("/api/v1/projects/published", "/api/v1/projects/mine")) {
            try {
                List<Map<String, Object>> list = restTemplate.exchange(professorServiceUrl + path, HttpMethod.GET, entity,
                        new ParameterizedTypeReference<List<Map<String, Object>>>() {}).getBody();
                if (list == null) continue;
                for (Map<String, Object> project : list) {
                    if (projectId.toString().equalsIgnoreCase(String.valueOf(project.get("id")))) {
                        Set<String> result = new HashSet<>();
                        if (project.get("tasks") instanceof List<?> tasks) {
                            for (Object task : tasks) {
                                if (task != null) result.add(String.valueOf(task).trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT));
                            }
                        }
                        return Optional.of(result);
                    }
                }
            } catch (Exception ignored) {
                // essai suivant
            }
        }
        return Optional.empty();
    }

    /** Prénom et nom d'un membre : lus sur le serveur (jamais envoyés par le navigateur). */
    private String[] userNames(UUID userId, ProjectTeam team, String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        HttpEntity<Void> entity = new HttpEntity<>(headers);
        Map<?, ?> user = null;
        try {
            user = restTemplate.exchange(authServiceUrl + "/api/v1/users/{id}", HttpMethod.GET, entity, Map.class, userId).getBody();
        } catch (Exception ignored) {
            // un étudiant ne peut lire que son propre compte : on passe par la liste des camarades
        }
        if (user == null) {
            try {
                List<Map<String, Object>> mates = restTemplate.exchange(authServiceUrl + "/api/v1/users/me/classmates", HttpMethod.GET, entity,
                        new ParameterizedTypeReference<List<Map<String, Object>>>() {}).getBody();
                if (mates != null) {
                    for (Map<String, Object> mate : mates) {
                        if (userId.toString().equalsIgnoreCase(String.valueOf(mate.get("id")))) {
                            user = mate;
                            break;
                        }
                    }
                }
            } catch (Exception ignored) {
                // noms laissés vides
            }
        }
        if (user == null) return new String[]{null, null};
        return new String[]{text(user.get("firstName")), text(user.get("lastName"))};
    }

    /** Suppression par le leader ou par celui qui a créé le groupe. */
    @Transactional
    public void delete(UUID projectId, UUID teamId, UUID me) {
        ProjectTeam team = teams.findById(teamId)
                .filter(t -> t.getProjectId().equals(projectId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Groupe introuvable."));
        if (!team.getLeaderId().equals(me) && !team.getCreatedBy().equals(me)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul le leader peut supprimer ce groupe.");
        }
        members.deleteByTeamId(teamId);
        teamTasks.deleteByTeamId(teamId);
        teams.delete(team);
    }

    /** Professor removal is allowed only after prof-service confirms ownership using the same JWT. */
    @Transactional
    public void deleteByProfessor(UUID projectId, String teamName, UUID professorId, String token) {
        verifyOwnership(projectId, token);
        String key = teamName == null ? "" : teamName.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
        teams.findByProjectIdAndNameKey(projectId, key).ifPresent(team -> {
            members.deleteByTeamId(team.getId());
            teamTasks.deleteByTeamId(team.getId());
            teams.delete(team);
        });
    }

    /** Étudiant supprimé : on le retire de ses groupes (groupe vide supprimé, nouveau leader désigné si besoin). */
    @Transactional
    public void removeStudent(UUID userId) {
        for (ProjectTeamMember membership : members.findByUserId(userId)) {
            UUID teamId = membership.getTeamId();
            members.delete(membership);
            members.flush();
            List<ProjectTeamMember> remaining = members.findByTeamId(teamId);
            teams.findById(teamId).ifPresent(team -> {
                if (remaining.isEmpty()) {
                    teams.delete(team);
                } else if (team.getLeaderId().equals(userId)) {
                    team.setLeaderId(remaining.get(0).getUserId());
                    team.setLeaderName(null, null);
                    teams.save(team);
                }
            });
        }
    }

    /**
     * Supprime les lignes de project_team_members dont le groupe n'existe plus (groupe supprimé directement dans la base) :
     * sinon ces étudiants resteraient « déjà dans un groupe » sans qu'aucun groupe ne s'affiche.
     */
    private void purgeOrphanMembers(UUID projectId) {
        Set<UUID> teamIds = teams.findByProjectIdOrderByCreatedAtAsc(projectId).stream()
                .map(ProjectTeam::getId).collect(Collectors.toSet());
        List<ProjectTeamMember> orphans = members.findByProjectId(projectId).stream()
                .filter(member -> !teamIds.contains(member.getTeamId())).toList();
        if (!orphans.isEmpty()) {
            members.deleteAll(orphans);
            members.flush();
        }
    }

    private void verifyOwnership(UUID projectId, String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        try {
            restTemplate.exchange(professorServiceUrl + "/api/v1/projects/{projectId}/ownership", HttpMethod.GET,
                    new HttpEntity<>(headers), Void.class, projectId);
        } catch (RestClientResponseException ex) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez pas consulter ce projet.");
        }
    }

    /** Copie campus / niveau / groupe du compte (auth-service) et le titre du projet (prof-service) dans le groupe. Jamais bloquant. */
    private void fillInfo(ProjectTeam team, UUID userId, String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        HttpEntity<Void> entity = new HttpEntity<>(headers);
        try {
            Map<?, ?> user = restTemplate.exchange(authServiceUrl + "/api/v1/users/{id}", HttpMethod.GET, entity, Map.class, userId).getBody();
            if (user != null) {
                team.setClassInfo(text(user.get("campus")), text(user.get("niveau")), text(user.get("groupe")));
            }
        } catch (Exception ignored) {
            // les infos seront complétées plus tard, à l'ouverture du projet par le professeur
        }
        for (String path : List.of("/api/v1/projects/published", "/api/v1/projects/mine")) {
            try {
                List<Map<String, Object>> list = restTemplate.exchange(professorServiceUrl + path, HttpMethod.GET, entity,
                        new ParameterizedTypeReference<List<Map<String, Object>>>() {}).getBody();
                if (list == null) continue;
                String id = team.getProjectId().toString();
                for (Map<String, Object> project : list) {
                    if (id.equalsIgnoreCase(String.valueOf(project.get("id")))) {
                        team.setProjectTitle(text(project.get("title")));
                        return;
                    }
                }
            } catch (Exception ignored) {
                // essai suivant
            }
        }
    }

    /**
     * Recopie nom et prénom du leader. Le professeur peut lire n'importe quel compte ; un étudiant ne peut lire que le sien,
     * donc pour un leader camarade on le retrouve dans la liste de ses camarades (même campus, niveau et groupe).
     */
    private void fillLeader(ProjectTeam team, String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        HttpEntity<Void> entity = new HttpEntity<>(headers);
        Map<?, ?> leader = null;
        try {
            leader = restTemplate.exchange(authServiceUrl + "/api/v1/users/{id}", HttpMethod.GET, entity, Map.class, team.getLeaderId()).getBody();
        } catch (Exception ignored) {
            // pas le droit de lire ce compte : on essaie la liste des camarades
        }
        if (leader == null) {
            try {
                List<Map<String, Object>> mates = restTemplate.exchange(authServiceUrl + "/api/v1/users/me/classmates", HttpMethod.GET, entity,
                        new ParameterizedTypeReference<List<Map<String, Object>>>() {}).getBody();
                if (mates != null) {
                    String id = team.getLeaderId().toString();
                    for (Map<String, Object> mate : mates) {
                        if (id.equalsIgnoreCase(String.valueOf(mate.get("id")))) {
                            leader = mate;
                            break;
                        }
                    }
                }
            } catch (Exception ignored) {
                // complété plus tard à l'ouverture du projet par le professeur
            }
        }
        if (leader != null) {
            team.setLeaderName(text(leader.get("firstName")), text(leader.get("lastName")));
        }
    }

    private static String text(Object value) {
        if (value == null) return null;
        String text = String.valueOf(value).trim();
        return text.isEmpty() ? null : text;
    }

    private ProjectTeamDto toDto(ProjectTeam team, List<UUID> memberIds) {
        return new ProjectTeamDto(team.getId(), team.getProjectId(), team.getName(), team.getLeaderId(), memberIds, team.getCreatedAt(),
                team.getCampus(), team.getNiveau(), team.getGroupe(), team.getProjectTitle(),
                team.getLeaderFirstName(), team.getLeaderLastName(), team.getGithubUrl());
    }
}

package com.smartcollab.student.service;

import com.smartcollab.student.dto.MiniTasksRequest;
import com.smartcollab.student.dto.MyTasksDto;
import com.smartcollab.student.dto.ProjectTeamDto;
import com.smartcollab.student.dto.ProjectActivityDto;
import java.time.OffsetDateTime;
import com.smartcollab.student.dto.ProjectTeamRequest;
import com.smartcollab.student.dto.TeamSetupRequest;
import com.smartcollab.student.dto.TeamTaskDto;
import com.smartcollab.student.dto.TeamProgressDto;
import com.smartcollab.student.dto.TeamProjectProgressRequest;
import com.smartcollab.student.model.TeamMilestoneProgress;
import com.smartcollab.student.model.TeamMilestoneProgressId;
import com.smartcollab.student.model.TeamMiniTask;
import com.smartcollab.student.model.TeamTask;
import com.smartcollab.student.repository.TeamMilestoneProgressRepository;
import com.smartcollab.student.repository.TeamMiniTaskRepository;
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
    private final TeamMiniTaskRepository miniTasks;
    private final TeamMilestoneProgressRepository milestoneProgress;
    private final GithubRepoValidator githubValidator;
    private final String professorServiceUrl;
    private final String authServiceUrl;
    private final RestTemplate restTemplate = new RestTemplate();

    public ProjectTeamService(ProjectTeamRepository teams, ProjectTeamMemberRepository members,
                              TeamTaskRepository teamTasks, TeamMiniTaskRepository miniTasks,
                              TeamMilestoneProgressRepository milestoneProgress, GithubRepoValidator githubValidator,
                              @Value("${services.prof-service.url:http://localhost:8087}") String professorServiceUrl,
                              @Value("${services.auth-service.url:http://localhost:8081}") String authServiceUrl) {
        this.teams = teams;
        this.members = members;
        this.teamTasks = teamTasks;
        this.miniTasks = miniTasks;
        this.milestoneProgress = milestoneProgress;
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
        purgeOrphanMembers(projectId);
        purgeEmptyTeams(projectId);
        Map<UUID, List<UUID>> byTeam = members.findByProjectId(projectId).stream()
                .collect(Collectors.groupingBy(ProjectTeamMember::getTeamId, LinkedHashMap::new,
                        Collectors.mapping(ProjectTeamMember::getUserId, Collectors.toList())));
        List<ProjectTeamDto> result = new ArrayList<>();
        List<ProjectTeam> list = teams.findByProjectIdOrderByCreatedAtAsc(projectId);
        syncProjectProgress(projectId, token);
        for (ProjectTeam team : list) {
            if (team.getCampus() == null || team.getNiveau() == null || team.getGroupe() == null || team.getProjectTitle() == null) {
                fillInfo(team, team.getCreatedBy(), token);
                teams.save(team);
            }
            if (team.getLeaderLastName() == null && team.getLeaderFirstName() == null) {
                fillLeader(team, token);
                teams.save(team);
            }
            result.add(toDto(team, byTeam.getOrDefault(team.getId(), List.of()), taskProgress(team.getId())));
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
            syncProjectProgress(projectId, token);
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

        miniTasks.deleteByTeamId(teamId);
        teamTasks.deleteByTeamId(teamId);
        teamTasks.flush();
        teamTasks.saveAll(rows);
        team.setGithubUrl(github);
        teams.save(team);
        syncProjectProgress(projectId, token);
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

    /** Groupe du projet, avec contrôle que l'étudiant en fait partie. */
    private ProjectTeam requireMemberTeam(UUID projectId, UUID teamId, UUID me) {
        ProjectTeam team = teams.findById(teamId)
                .filter(t -> t.getProjectId().equals(projectId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Groupe introuvable."));
        if (members.findByTeamId(teamId).stream().noneMatch(m -> m.getUserId().equals(me))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne faites pas partie de ce groupe.");
        }
        return team;
    }

    /** Mes tâches (celles que le leader m'a attribuées) avec mes mini-tâches. */
    @Transactional(readOnly = true)
    public MyTasksDto myTasks(UUID projectId, UUID teamId, UUID me) {
        requireMemberTeam(projectId, teamId, me);
        return buildMine(teamId, me, teamTasks.findByTeamIdAndUserIdOrderByPositionAsc(teamId, me));
    }

    private MyTasksDto buildMine(UUID teamId, UUID me, List<TeamTask> mine) {
        Map<String, List<MyTasksDto.Mini>> byTask = new HashMap<>();
        for (TeamMiniTask mini : miniTasks.findByTeamIdAndUserIdOrderByPositionAsc(teamId, me)) {
            byTask.computeIfAbsent(mini.getTaskTitle(), k -> new ArrayList<>())
                    .add(new MyTasksDto.Mini(mini.getId(), mini.getTitle(), mini.getStatus()));
        }
        boolean done = !mine.isEmpty() && mine.stream().allMatch(TeamTask::isMiniDone);
        List<MyTasksDto.Item> items = mine.stream()
                .map(t -> new MyTasksDto.Item(t.getTitle(), byTask.getOrDefault(t.getTitle(), List.of()), t.getStatus()))
                .toList();
        return new MyTasksDto(done, items);
    }

    /**
     * Enregistre les mini-tâches de l'étudiant connecté : 4 maximum par tâche, facultatives, uniquement pour ses propres tâches.
     * Remplace les anciennes mini-tâches (en gardant le statut de celles qui existaient déjà) et marque l'étape comme terminée
     * (mini_done) : à la prochaine visite on affiche directement la liste.
     */
    @Transactional
    public MyTasksDto saveMiniTasks(UUID projectId, UUID teamId, UUID me, MiniTasksRequest request, String token) {
        requireMemberTeam(projectId, teamId, me);
        List<TeamTask> mine = teamTasks.findByTeamIdAndUserIdOrderByPositionAsc(teamId, me);
        if (mine.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Aucune tâche ne vous est attribuée.");
        }
        Set<String> myTitles = mine.stream().map(TeamTask::getTitle).collect(Collectors.toSet());

        Map<String, List<String>> clean = new HashMap<>();
        List<MiniTasksRequest.Item> items = request == null || request.tasks() == null ? List.of() : request.tasks();
        for (MiniTasksRequest.Item item : items) {
            if (item == null || item.title() == null || !myTitles.contains(item.title())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Une mini-tâche est rattachée à une tâche qui n'est pas la vôtre.");
            }
            List<String> list = new ArrayList<>();
            Set<String> seen = new HashSet<>();
            for (String raw : item.miniTasks() == null ? List.<String>of() : item.miniTasks()) {
                String title = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
                if (title.isEmpty()) continue;
                if (title.length() > 100) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Une mini-tâche est trop longue (100 caractères maximum).");
                }
                if (!seen.add(title.toLowerCase(Locale.ROOT))) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La mini-tâche « " + title + " » est saisie plusieurs fois.");
                }
                list.add(title);
            }
            if (list.size() > 4) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "4 mini-tâches maximum par tâche.");
            }
            clean.put(item.title(), list);
        }

        // statuts déjà enregistrés : une mini-tâche qui existe encore garde son statut
        Map<String, TeamMiniTask> oldMinis = new HashMap<>();
        for (TeamMiniTask old : miniTasks.findByTeamIdAndUserIdOrderByPositionAsc(teamId, me)) {
            oldMinis.put(old.getTaskTitle() + "||" + old.getTitle().toLowerCase(Locale.ROOT), old);
        }
        miniTasks.deleteByTeamIdAndUserId(teamId, me);
        miniTasks.flush();
        List<TeamMiniTask> rows = new ArrayList<>();
        for (TeamTask task : mine) {
            int position = 0;
            for (String title : clean.getOrDefault(task.getTitle(), List.of())) {
                TeamMiniTask row = new TeamMiniTask(teamId, me, task.getTitle(), title, position++);
                TeamMiniTask kept = oldMinis.get(task.getTitle() + "||" + title.toLowerCase(Locale.ROOT));
                if (kept != null) {
                    row.setStatus(kept.getStatus());
                    row.setStatusAt(kept.getStatusAt());
                }
                rows.add(row);
            }
            task.setMiniDone(true);
        }
        miniTasks.saveAll(rows);
        teamTasks.saveAll(mine);
        syncProjectProgress(projectId, token);
        return buildMine(teamId, me, mine);
    }

    /**
     * Change le statut d'une de mes mini-tâches. Règle : une mini-tâche FINI est définitive,
     * elle ne peut plus repasser à EN_COURS ni à PAS_ENCORE (vérifié ici, pas seulement dans l'interface).
     */
    @Transactional
    public MyTasksDto.Mini updateMiniStatus(UUID projectId, UUID teamId, UUID me, Long miniId, String requested, String token) {
        requireMemberTeam(projectId, teamId, me);
        String status = requested == null ? "" : requested.trim().toUpperCase(Locale.ROOT);
        if (!status.equals(TeamMiniTask.STATUS_TODO) && !status.equals(TeamMiniTask.STATUS_DOING) && !status.equals(TeamMiniTask.STATUS_DONE)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Statut invalide.");
        }
        TeamMiniTask mini = miniTasks.findById(miniId)
                .filter(m -> m.getTeamId().equals(teamId) && m.getUserId().equals(me))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Mini-tâche introuvable."));
        String current = mini.getStatus();
        if (current.equals(TeamMiniTask.STATUS_DONE) && !status.equals(TeamMiniTask.STATUS_DONE)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette mini-tâche est terminée : elle ne peut plus être modifiée.");
        }
        if (!current.equals(status)) {
            mini.setStatus(status);
            mini.setStatusAt(OffsetDateTime.now());
        }
        miniTasks.save(mini);
        syncProjectProgress(projectId, token);
        return new MyTasksDto.Mini(mini.getId(), mini.getTitle(), mini.getStatus());
    }

    /** Statut d'une de mes tâches SANS mini-tâche (mêmes règles : « Fini » est définitif). */
    @Transactional
    public MyTasksDto updateTaskStatus(UUID projectId, UUID teamId, UUID me, String title, String requested, String token) {
        requireMemberTeam(projectId, teamId, me);
        String status = requested == null ? "" : requested.trim().toUpperCase(Locale.ROOT);
        if (!status.equals(TeamMiniTask.STATUS_TODO) && !status.equals(TeamMiniTask.STATUS_DOING) && !status.equals(TeamMiniTask.STATUS_DONE)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Statut invalide.");
        }
        List<TeamTask> mine = teamTasks.findByTeamIdAndUserIdOrderByPositionAsc(teamId, me);
        TeamTask task = mine.stream().filter(t -> t.getTitle().equals(title)).findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Tâche introuvable."));
        if (miniTasks.findByTeamIdAndUserIdOrderByPositionAsc(teamId, me).stream().anyMatch(m -> m.getTaskTitle().equals(title))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette tâche se suit par ses mini-tâches.");
        }
        if (task.getStatus().equals(TeamMiniTask.STATUS_DONE) && !status.equals(TeamMiniTask.STATUS_DONE)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cette tâche est terminée : elle ne peut plus être modifiée.");
        }
        if (!task.getStatus().equals(status)) {
            task.changeStatus(status);
            teamTasks.save(task);
        }
        syncProjectProgress(projectId, token);
        return buildMine(teamId, me, mine);
    }

    /**
     * Avancement du groupe : toutes les tâches attribuées pèsent le même poids. Une tâche avance selon la part de ses
     * mini-tâches terminées ; sans mini-tâche, elle compte quand elle est elle-même « Fini ».
     */
    @Transactional(readOnly = true)
    public ProjectActivityDto activity(UUID projectId, UUID teamId, UUID me) {
        requireMemberTeam(projectId, teamId, me);
        List<TeamTask> all = teamTasks.findByTeamIdOrderByPositionAsc(teamId);
        Map<UUID, Double> done = new LinkedHashMap<>();
        Map<UUID, Map<String, List<TeamMiniTask>>> minisByUser = new HashMap<>();
        List<ProjectActivityDto.Event> events = new ArrayList<>();
        for (TeamTask task : all) {
            UUID user = task.getUserId();
            List<TeamMiniTask> minis = minisByUser.computeIfAbsent(user, id -> miniTasks.findByTeamIdAndUserIdOrderByPositionAsc(teamId, id)
                            .stream().collect(Collectors.groupingBy(TeamMiniTask::getTaskTitle)))
                    .getOrDefault(task.getTitle(), List.of());
            double progress;
            if (minis.isEmpty()) {
                progress = task.getStatus().equals(TeamMiniTask.STATUS_DONE) ? 1 : 0;
                if (!task.getStatus().equals(TeamMiniTask.STATUS_TODO)) {
                    events.add(new ProjectActivityDto.Event(user, task.getTitle(), task.getTitle(), task.getStatus(), task.getStatusAt()));
                }
            } else {
                progress = (double) minis.stream().filter(m -> m.getStatus().equals(TeamMiniTask.STATUS_DONE)).count() / minis.size();
                for (TeamMiniTask mini : minis) {
                    if (mini.getStatus().equals(TeamMiniTask.STATUS_TODO)) continue;
                    events.add(new ProjectActivityDto.Event(user, mini.getTitle(), task.getTitle(), mini.getStatus(), mini.getStatusAt()));
                }
            }
            done.merge(user, progress, Double::sum);
        }
        // arrondi cumulé : la somme des parts affichées est exactement le total affiché
        List<ProjectActivityDto.Member> parts = new ArrayList<>();
        double sum = 0;
        int previous = 0;
        for (Map.Entry<UUID, Double> entry : done.entrySet()) {
            sum += entry.getValue();
            int current = (int) Math.round(100 * sum / all.size());
            parts.add(new ProjectActivityDto.Member(entry.getKey(), current - previous));
            previous = current;
        }
        events.sort(Comparator.comparing(ProjectActivityDto.Event::at, Comparator.nullsFirst(Comparator.naturalOrder())));
        return new ProjectActivityDto(previous, parts, events);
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
    public void delete(UUID projectId, UUID teamId, UUID me, String token) {
        ProjectTeam team = teams.findById(teamId)
                .filter(t -> t.getProjectId().equals(projectId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Groupe introuvable."));
        if (!team.getLeaderId().equals(me) && !team.getCreatedBy().equals(me)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul le leader peut supprimer ce groupe.");
        }
        members.deleteByTeamId(teamId);
        miniTasks.deleteByTeamId(teamId);
        teamTasks.deleteByTeamId(teamId);
        milestoneProgress.deleteByTeamId(teamId);
        teams.delete(team);
        teams.flush();
        syncProjectProgress(projectId, token);
    }

    /** Professor removal is allowed only after prof-service confirms ownership using the same JWT. */
    @Transactional
    public void deleteByProfessor(UUID projectId, String teamName, UUID professorId, String token) {
        verifyOwnership(projectId, token);
        String key = teamName == null ? "" : teamName.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
        teams.findByProjectIdAndNameKey(projectId, key).ifPresent(team -> {
            members.deleteByTeamId(team.getId());
            miniTasks.deleteByTeamId(team.getId());
            teamTasks.deleteByTeamId(team.getId());
            milestoneProgress.deleteByTeamId(team.getId());
            teams.delete(team);
        });
        teams.flush();
        syncProjectProgress(projectId, token);
    }

    @Transactional
    public void deleteTeamByProfessor(UUID projectId, UUID teamId, String token) {
        verifyOwnership(projectId, token);
        ProjectTeam team = teams.findById(teamId)
                .filter(t -> t.getProjectId().equals(projectId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Groupe introuvable."));
        members.deleteByTeamId(team.getId());
        miniTasks.deleteByTeamId(team.getId());
        teamTasks.deleteByTeamId(team.getId());
        milestoneProgress.deleteByTeamId(team.getId());
        teams.delete(team);
        teams.flush();
        syncProjectProgress(projectId, token);
    }

    private void syncProjectProgress(UUID projectId, String token) {
        if (token == null || token.isBlank()) return;
        purgeOrphanMembers(projectId);
        purgeEmptyTeams(projectId);
        List<ProjectTeam> projectTeams = teams.findByProjectIdOrderByCreatedAtAsc(projectId);
        List<UUID> milestoneIds = projectMilestoneIds(projectId, token);
        int completedTeams = (int) projectTeams.stream().filter(team -> isTeamComplete(team.getId(), milestoneIds)).count();
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        try {
            TeamProjectProgressRequest body = new TeamProjectProgressRequest(projectTeams.size(), completedTeams);
            restTemplate.exchange(professorServiceUrl + "/api/v1/projects/{projectId}/team-progress",
                    HttpMethod.POST, new HttpEntity<>(body, headers), Void.class, projectId);
        } catch (Exception ex) {
            log.warn("Impossible de synchroniser l'état du projet {} : {}", projectId, ex.getMessage());
        }
    }

    private boolean isTeamComplete(UUID teamId, List<UUID> milestoneIds) {
        if (!milestoneIds.isEmpty()) {
            Map<UUID, String> progress = milestoneProgress.findByTeamId(teamId).stream()
                    .collect(Collectors.toMap(TeamMilestoneProgress::getMilestoneId, TeamMilestoneProgress::getStatus, (a, b) -> b));
            return milestoneIds.stream().allMatch(id -> TeamMilestoneProgress.COMPLETED.equals(progress.get(id)));
        }
        List<TeamTask> tasks = teamTasks.findByTeamIdOrderByPositionAsc(teamId);
        if (tasks.isEmpty()) return false;
        List<TeamMiniTask> minis = miniTasks.findByTeamIdOrderByPositionAsc(teamId);
        Map<String, List<TeamMiniTask>> minisByTask = minis.stream().collect(Collectors.groupingBy(TeamMiniTask::getTaskTitle));
        return tasks.stream().allMatch(task -> {
            List<TeamMiniTask> subtasks = minisByTask.getOrDefault(task.getTitle(), List.of()).stream()
                    .filter(mini -> mini.getUserId().equals(task.getUserId())).toList();
            return subtasks.isEmpty() ? TeamMiniTask.STATUS_DONE.equals(task.getStatus())
                    : subtasks.stream().allMatch(mini -> TeamMiniTask.STATUS_DONE.equals(mini.getStatus()));
        });
    }

    private List<UUID> projectMilestoneIds(UUID projectId, String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        HttpEntity<Void> entity = new HttpEntity<>(headers);
        try {
            List<Map<String, Object>> projects = restTemplate.exchange(professorServiceUrl + "/api/v1/projects/published",
                    HttpMethod.GET, entity, new ParameterizedTypeReference<List<Map<String, Object>>>() {}).getBody();
            if (projects == null) return List.of();
            for (Map<String, Object> project : projects) {
                if (!projectId.toString().equalsIgnoreCase(String.valueOf(project.get("id")))) continue;
                Object raw = project.get("milestones");
                if (!(raw instanceof List<?> values)) return List.of();
                return values.stream().filter(Map.class::isInstance).map(Map.class::cast)
                        .map(value -> value.get("id")).filter(Objects::nonNull).map(String::valueOf)
                        .map(value -> { try { return UUID.fromString(value); } catch (IllegalArgumentException ex) { return null; } })
                        .filter(Objects::nonNull).toList();
            }
        } catch (Exception ex) {
            log.warn("Impossible de charger les étapes du projet {} : {}", projectId, ex.getMessage());
        }
        return List.of();
    }

    /** Met à jour le statut d'un jalon pour un groupe (membre de l'équipe ou professeur propriétaire du projet). */
    @Transactional
    public ProjectTeamDto updateMilestone(UUID projectId, UUID teamId, UUID me, String role, String token,
                                          UUID milestoneId, String requestedStatus) {
        ProjectTeam team = teams.findById(teamId)
                .filter(t -> t.getProjectId().equals(projectId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Groupe introuvable."));
        if ("PROFESSOR".equals(role)) {
            verifyOwnership(projectId, token);
        } else if (members.findByTeamId(teamId).stream().noneMatch(m -> m.getUserId().equals(me))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne faites pas partie de ce groupe.");
        }
        if (milestoneId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Jalon invalide.");
        }
        String status = requestedStatus == null ? "" : requestedStatus.trim().toUpperCase(Locale.ROOT);
        if (!List.of(TeamMilestoneProgress.NOT_STARTED, TeamMilestoneProgress.IN_PROGRESS, TeamMilestoneProgress.COMPLETED).contains(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Statut de jalon invalide.");
        }
        TeamMilestoneProgressId id = new TeamMilestoneProgressId(teamId, milestoneId);
        if (TeamMilestoneProgress.NOT_STARTED.equals(status)) {
            milestoneProgress.deleteById(id);
        } else {
            TeamMilestoneProgress row = milestoneProgress.findById(id)
                    .orElseGet(() -> new TeamMilestoneProgress(teamId, projectId, milestoneId, status));
            row.setStatus(status);
            milestoneProgress.save(row);
        }
        syncProjectProgress(projectId, token);
        List<UUID> memberIds = members.findByTeamId(teamId).stream().map(ProjectTeamMember::getUserId).toList();
        return toDto(team, memberIds, "PROFESSOR".equals(role) ? taskProgress(teamId) : null);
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
                    miniTasks.deleteByTeamId(teamId);
                    teamTasks.deleteByTeamId(teamId);
                    milestoneProgress.deleteByTeamId(teamId);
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

    private void purgeEmptyTeams(UUID projectId) {
        for (ProjectTeam team : teams.findByProjectIdOrderByCreatedAtAsc(projectId)) {
            if (!members.findByTeamId(team.getId()).isEmpty()) continue;
            miniTasks.deleteByTeamId(team.getId());
            teamTasks.deleteByTeamId(team.getId());
            milestoneProgress.deleteByTeamId(team.getId());
            teams.delete(team);
        }
        teams.flush();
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

    private List<TeamProgressDto> taskProgress(UUID teamId) {
        var minis = miniTasks.findByTeamIdOrderByPositionAsc(teamId).stream().collect(
                Collectors.groupingBy(m -> m.getUserId() + "|" + m.getTaskTitle()));
        return teamTasks.findByTeamIdOrderByPositionAsc(teamId).stream().map(task ->
                new TeamProgressDto(task.getUserId(), task.getUserFirstName(), task.getUserLastName(), task.getTitle(),
                        minis.getOrDefault(task.getUserId() + "|" + task.getTitle(), List.of()).stream()
                                .map(m -> new TeamProgressDto.Mini(m.getId(), m.getTitle(), m.getStatus())).toList()))
                .toList();
    }

    private ProjectTeamDto toDto(ProjectTeam team, List<UUID> memberIds) {
        return toDto(team, memberIds, null);
    }

    private Map<UUID, String> milestonesMap(UUID teamId) {
        Map<UUID, String> map = new LinkedHashMap<>();
        for (TeamMilestoneProgress row : milestoneProgress.findByTeamId(teamId)) {
            map.put(row.getMilestoneId(), row.getStatus());
        }
        return map;
    }

    private ProjectTeamDto toDto(ProjectTeam team, List<UUID> memberIds, List<TeamProgressDto> progress) {
        return new ProjectTeamDto(team.getId(), team.getProjectId(), team.getName(), team.getLeaderId(), memberIds, team.getCreatedAt(),
                team.getCampus(), team.getNiveau(), team.getGroupe(), team.getProjectTitle(),
                team.getLeaderFirstName(), team.getLeaderLastName(), team.getGithubUrl(), progress, milestonesMap(team.getId()));
    }
}

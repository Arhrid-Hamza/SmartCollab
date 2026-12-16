package com.smartcollab.student.service;

import com.smartcollab.student.dto.ProjectTeamDto;
import com.smartcollab.student.dto.ProjectTeamRequest;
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

/**
 * Groupes d'un projet. Tout est cloisonné par projet : les groupes d'un projet (donc d'un professeur)
 * n'apparaissent jamais dans un autre projet, et un nom de groupe peut être réutilisé d'un projet à l'autre.
 */
@Service
public class ProjectTeamService {

    private static final int MAX_MEMBERS = 20;

    private final ProjectTeamRepository teams;
    private final ProjectTeamMemberRepository members;
    private final String professorServiceUrl;
    private final RestTemplate restTemplate = new RestTemplate();

    public ProjectTeamService(ProjectTeamRepository teams, ProjectTeamMemberRepository members,
                              @Value("${services.prof-service.url:http://localhost:8087}") String professorServiceUrl) {
        this.teams = teams;
        this.members = members;
        this.professorServiceUrl = professorServiceUrl;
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

    @Transactional
    public ProjectTeamDto create(UUID projectId, UUID me, ProjectTeamRequest request) {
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

        String key = name.toLowerCase(Locale.ROOT);
        if (teams.existsByProjectIdAndNameKey(projectId, key)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Le nom « " + name + " » est déjà utilisé dans ce projet.");
        }
        if (!members.findByProjectIdAndUserIdIn(projectId, wanted).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Un ou plusieurs étudiants ont déjà un groupe dans ce projet.");
        }

        try {
            ProjectTeam team = teams.saveAndFlush(new ProjectTeam(projectId, name, key, leader, me));
            for (UUID userId : wanted) {
                members.save(new ProjectTeamMember(team.getId(), projectId, userId));
            }
            members.flush();
            return toDto(team, new ArrayList<>(wanted));
        } catch (DataIntegrityViolationException e) {
            // deux étudiants ont validé en même temps : les contraintes uniques de la base tranchent
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ce nom de groupe ou l'un des étudiants est déjà pris dans ce projet.");
        }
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
        teams.delete(team);
    }

    /** Professor removal is allowed only after prof-service confirms ownership using the same JWT. */
    @Transactional
    public void deleteByProfessor(UUID projectId, String teamName, UUID professorId, String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        try {
            restTemplate.exchange(professorServiceUrl + "/api/v1/projects/{projectId}/ownership", HttpMethod.GET,
                    new HttpEntity<>(headers), Void.class, projectId);
        } catch (RestClientResponseException ex) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez pas modifier ce projet.");
        }
        String key = teamName == null ? "" : teamName.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
        teams.findByProjectIdAndNameKey(projectId, key).ifPresent(team -> {
            members.deleteByTeamId(team.getId());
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
                    teams.save(team);
                }
            });
        }
    }

    private ProjectTeamDto toDto(ProjectTeam team, List<UUID> memberIds) {
        return new ProjectTeamDto(team.getId(), team.getProjectId(), team.getName(), team.getLeaderId(), memberIds, team.getCreatedAt());
    }
}

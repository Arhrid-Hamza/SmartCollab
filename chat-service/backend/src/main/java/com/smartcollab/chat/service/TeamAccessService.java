package com.smartcollab.chat.service;

import com.smartcollab.chat.model.ChatMessage;
import com.smartcollab.chat.security.AuthenticatedUser;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Contrôle d'accès aux discussions :
 *  - canal TEAM      : réservé aux étudiants membres de l'équipe (vérifié auprès de student-service).
 *  - canal PROF_TEAM : réservé aux étudiants membres de l'équipe OU au professeur propriétaire du projet
 *                      (vérifié auprès de prof-service).
 * Les réponses positives sont gardées 60 s en mémoire.
 */
@Service
public class TeamAccessService {

    private static final long TTL_MS = 60_000;

    private final RestTemplate http;
    private final String studentServiceUrl;
    private final String profServiceUrl;
    private final Map<String, Long> memberUntil = new ConcurrentHashMap<>();
    private final Map<String, Long> ownerUntil = new ConcurrentHashMap<>();
    private final Map<String, Long> teamExistsUntil = new ConcurrentHashMap<>();
    private final Map<String, Long> leaderUntil = new ConcurrentHashMap<>();

    public TeamAccessService(RestTemplate http,
                             @Value("${services.student-service.url}") String studentServiceUrl,
                             @Value("${services.prof-service.url:http://localhost:8087}") String profServiceUrl) {
        this.http = http;
        this.studentServiceUrl = studentServiceUrl;
        this.profServiceUrl = profServiceUrl;
    }

    public boolean canAccess(String channel, UUID projectId, UUID teamId, AuthenticatedUser user, String jwt) {
        if (user == null || user.userId() == null) return false;
        if (ChatMessage.CHANNEL_DIRECT.equals(channel)) {
            if ("PROFESSOR".equals(user.role())) {
                return user.userId().equals(projectId);
            }
            if ("STUDENT".equals(user.role())) {
                return user.userId().equals(teamId);
            }
            return false;
        }
        if (ChatMessage.CHANNEL_PROF_TEAM.equals(channel)) {
            if ("PROFESSOR".equals(user.role())) {
                return isProjectOwner(projectId, user.userId(), jwt) && teamBelongsToProject(projectId, teamId, jwt);
            }
            if ("STUDENT".equals(user.role())) {
                return isMember(projectId, teamId, user.userId(), jwt);
            }
            return false;
        }
        // Canal TEAM : strictement entre étudiants membres de l'équipe
        return "STUDENT".equals(user.role()) && isMember(projectId, teamId, user.userId(), jwt);
    }

    public void requireAccess(String channel, UUID projectId, UUID teamId, AuthenticatedUser user, String jwt) {
        if (!canAccess(channel, projectId, teamId, user, jwt)) {
            String message = ChatMessage.CHANNEL_DIRECT.equals(channel)
                    ? "Vous n'avez pas accès à cette conversation directe."
                    : ChatMessage.CHANNEL_PROF_TEAM.equals(channel)
                        ? "Vous n'avez pas accès à cette discussion de projet."
                        : "Vous ne faites pas partie de ce groupe.";
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, message);
        }
    }

    /** Dans le salon professeur, seuls le professeur propriétaire et le leader peuvent publier. */
    public boolean canWrite(String channel, UUID projectId, UUID teamId, AuthenticatedUser user, String jwt) {
        if (!ChatMessage.CHANNEL_PROF_TEAM.equals(channel)) return canAccess(channel, projectId, teamId, user, jwt);
        if (user == null || user.userId() == null) return false;
        if ("PROFESSOR".equals(user.role())) return canAccess(channel, projectId, teamId, user, jwt);
        return "STUDENT".equals(user.role()) && isLeader(projectId, teamId, user.userId(), jwt);
    }

    public void requireWrite(String channel, UUID projectId, UUID teamId, AuthenticatedUser user, String jwt) {
        if (!canWrite(channel, projectId, teamId, user, jwt)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Seul le professeur ou le leader du groupe peut écrire dans cette discussion.");
        }
    }

    public boolean isLeader(UUID projectId, UUID teamId, UUID userId, String jwt) {
        String key = projectId + ":" + teamId + ":" + userId;
        Long until = leaderUntil.get(key);
        long now = System.currentTimeMillis();
        if (until != null && until > now) return true;
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(jwt);
        try {
            List<Map<String, Object>> teams = http.exchange(
                    studentServiceUrl + "/api/v1/students/projects/{projectId}/teams", HttpMethod.GET,
                    new HttpEntity<>(headers), new ParameterizedTypeReference<List<Map<String, Object>>>() {}, projectId).getBody();
            if (teams != null && teams.stream().anyMatch(team -> teamId.toString().equalsIgnoreCase(String.valueOf(team.get("id")))
                    && userId.toString().equalsIgnoreCase(String.valueOf(team.get("leaderId"))))) {
                leaderUntil.put(key, now + TTL_MS);
                return true;
            }
        } catch (Exception ignored) { /* refus par prudence si student-service est indisponible */ }
        leaderUntil.remove(key);
        return false;
    }

    public boolean isProjectOwner(UUID projectId, UUID professorId, String jwt) {
        String key = projectId + ":" + professorId;
        Long until = ownerUntil.get(key);
        long now = System.currentTimeMillis();
        if (until != null && until > now) return true;

        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(jwt);
        try {
            http.exchange(
                    profServiceUrl + "/api/v1/projects/{projectId}/ownership",
                    HttpMethod.GET,
                    new HttpEntity<>(headers),
                    Void.class,
                    projectId);
            ownerUntil.put(key, now + TTL_MS);
            return true;
        } catch (Exception ignored) {
            ownerUntil.remove(key);
            return false;
        }
    }

    public void requireProjectOwner(UUID projectId, UUID professorId, String jwt) {
        if (!isProjectOwner(projectId, professorId, jwt)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous n'êtes pas propriétaire de ce projet.");
        }
    }

    public boolean teamBelongsToProject(UUID projectId, UUID teamId, String jwt) {
        String key = projectId + ":" + teamId;
        Long until = teamExistsUntil.get(key);
        long now = System.currentTimeMillis();
        if (until != null && until > now) return true;

        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(jwt);
        try {
            List<Map<String, Object>> teams = http.exchange(
                    studentServiceUrl + "/api/v1/students/projects/{projectId}/teams",
                    HttpMethod.GET,
                    new HttpEntity<>(headers),
                    new ParameterizedTypeReference<List<Map<String, Object>>>() {},
                    projectId).getBody();
            if (teams != null && teams.stream().anyMatch(team -> teamId.toString().equalsIgnoreCase(String.valueOf(team.get("id"))))) {
                teamExistsUntil.put(key, now + TTL_MS);
                return true;
            }
        } catch (Exception ignored) {
            // student-service injoignable : refus par prudence
        }
        teamExistsUntil.remove(key);
        return false;
    }

    public boolean isMember(UUID projectId, UUID teamId, UUID userId, String jwt) {
        String key = projectId + ":" + teamId + ":" + userId;
        Long until = memberUntil.get(key);
        long now = System.currentTimeMillis();
        if (until != null && until > now) return true;

        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(jwt);
        try {
            List<Map<String, Object>> teams = http.exchange(
                    studentServiceUrl + "/api/v1/students/projects/{projectId}/teams", HttpMethod.GET, new HttpEntity<>(headers),
                    new ParameterizedTypeReference<List<Map<String, Object>>>() {}, projectId).getBody();
            if (teams == null) return false;
            for (Map<String, Object> team : teams) {
                if (!teamId.toString().equalsIgnoreCase(String.valueOf(team.get("id")))) continue;
                if (team.get("memberIds") instanceof List<?> ids
                        && ids.stream().anyMatch(id -> userId.toString().equalsIgnoreCase(String.valueOf(id)))) {
                    memberUntil.put(key, now + TTL_MS);
                    return true;
                }
            }
        } catch (Exception ignored) {
            // student-service injoignable ou refus : par prudence, pas d'accès
        }
        memberUntil.remove(key);
        return false;
    }

    public void requireMember(UUID projectId, UUID teamId, UUID userId, String jwt) {
        if (!isMember(projectId, teamId, userId, jwt)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne faites pas partie de ce groupe.");
        }
    }
}

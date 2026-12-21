package com.smartcollab.chat.service;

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
 * « Cet étudiant fait-il partie de ce groupe ? » : la réponse vient de student-service (qui possède les groupes),
 * demandée avec le JWT de l'étudiant lui-même. Les réponses positives sont gardées 60 s pour ne pas interroger
 * student-service à chaque message.
 */
@Service
public class TeamAccessService {

    private static final long TTL_MS = 60_000;

    private final RestTemplate http;
    private final String studentServiceUrl;
    private final Map<String, Long> memberUntil = new ConcurrentHashMap<>();

    public TeamAccessService(RestTemplate http, @Value("${services.student-service.url}") String studentServiceUrl) {
        this.http = http;
        this.studentServiceUrl = studentServiceUrl;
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

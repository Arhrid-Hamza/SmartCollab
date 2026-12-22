package com.smartcollab.chat.service;

import com.smartcollab.chat.model.ChatChannel;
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
 * Qui peut lire / écrire dans une discussion ? La réponse vient de student-service (qui possède les groupes),
 * demandée avec le JWT de l'utilisateur lui-même. Pour un professeur, student-service vérifie que le projet est le sien.
 *  - GROUP : les membres du groupe lisent et écrivent ; le professeur n'y a pas accès.
 *  - PROF  : les membres lisent ; seuls le leader et le professeur du projet écrivent.
 * Les réponses positives sont gardées 60 s pour ne pas interroger student-service à chaque message.
 */
@Service
public class TeamAccessService {

    private static final long TTL_MS = 60_000;

    private record Access(boolean member, boolean leader, boolean professor, long until) {}

    private final RestTemplate http;
    private final String studentServiceUrl;
    private final Map<String, Access> cache = new ConcurrentHashMap<>();

    public TeamAccessService(RestTemplate http, @Value("${services.student-service.url}") String studentServiceUrl) {
        this.http = http;
        this.studentServiceUrl = studentServiceUrl;
    }

    public boolean canRead(ChatChannel channel, UUID projectId, UUID teamId, AuthenticatedUser user, String jwt) {
        Access a = lookup(projectId, teamId, user, jwt);
        return a != null && (a.member() || (channel == ChatChannel.PROF && a.professor()));
    }

    public boolean canWrite(ChatChannel channel, UUID projectId, UUID teamId, AuthenticatedUser user, String jwt) {
        Access a = lookup(projectId, teamId, user, jwt);
        if (a == null) return false;
        return channel == ChatChannel.GROUP ? a.member() : a.leader() || a.professor();
    }

    public void requireRead(ChatChannel channel, UUID projectId, UUID teamId, AuthenticatedUser user, String jwt) {
        if (!canRead(channel, projectId, teamId, user, jwt)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous n'avez pas accès à cette discussion.");
        }
    }

    public void requireWrite(ChatChannel channel, UUID projectId, UUID teamId, AuthenticatedUser user, String jwt) {
        if (!canWrite(channel, projectId, teamId, user, jwt)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, channel == ChatChannel.PROF
                    ? "Seul le leader du groupe peut écrire au professeur."
                    : "Vous ne faites pas partie de ce groupe.");
        }
    }

    private Access lookup(UUID projectId, UUID teamId, AuthenticatedUser user, String jwt) {
        String key = projectId + ":" + teamId + ":" + user.userId();
        Access known = cache.get(key);
        long now = System.currentTimeMillis();
        if (known != null && known.until() > now) return known;

        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(jwt);
        try {
            List<Map<String, Object>> teams = http.exchange(
                    studentServiceUrl + "/api/v1/students/projects/{projectId}/teams", HttpMethod.GET, new HttpEntity<>(headers),
                    new ParameterizedTypeReference<List<Map<String, Object>>>() {}, projectId).getBody();
            if (teams == null) return null;
            String me = user.userId().toString();
            for (Map<String, Object> team : teams) {
                if (!teamId.toString().equalsIgnoreCase(String.valueOf(team.get("id")))) continue;
                boolean student = "STUDENT".equals(user.role());
                boolean member = student && team.get("memberIds") instanceof List<?> ids
                        && ids.stream().anyMatch(id -> me.equalsIgnoreCase(String.valueOf(id)));
                boolean leader = member && me.equalsIgnoreCase(String.valueOf(team.get("leaderId")));
                boolean professor = "PROFESSOR".equals(user.role()); // la liste n'est donnée qu'au professeur du projet
                if (!member && !professor) break;
                Access access = new Access(member, leader, professor, now + TTL_MS);
                cache.put(key, access);
                return access;
            }
        } catch (Exception ignored) {
            // student-service injoignable ou refus : par prudence, pas d'accès
        }
        cache.remove(key);
        return null;
    }
}

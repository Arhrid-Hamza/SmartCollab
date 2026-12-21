package com.smartcollab.chat.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/** Prénom et nom de l'auteur d'un message : lus sur auth-service (jamais envoyés par le navigateur), puis gardés en mémoire. */
@Service
public class UserDirectory {

    private final RestTemplate http;
    private final String authServiceUrl;
    private final Map<UUID, String[]> cache = new ConcurrentHashMap<>();

    public UserDirectory(RestTemplate http, @Value("${services.auth-service.url}") String authServiceUrl) {
        this.http = http;
        this.authServiceUrl = authServiceUrl;
    }

    /** {prénom, nom} de l'utilisateur du JWT ; chaînes vides si auth-service ne répond pas. */
    public String[] namesOf(UUID userId, String jwt) {
        String[] known = cache.get(userId);
        if (known != null) return known;
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(jwt);
        try {
            Map<?, ?> me = http.exchange(authServiceUrl + "/api/v1/users/me", HttpMethod.GET, new HttpEntity<>(headers), Map.class).getBody();
            if (me != null && userId.toString().equalsIgnoreCase(String.valueOf(me.get("id")))) {
                String[] names = {text(me.get("firstName")), text(me.get("lastName"))};
                cache.put(userId, names);
                return names;
            }
        } catch (Exception ignored) {
            // noms vides : le message est quand même enregistré
        }
        return new String[]{"", ""};
    }

    private static String text(Object value) {
        return value == null ? "" : String.valueOf(value);
    }
}

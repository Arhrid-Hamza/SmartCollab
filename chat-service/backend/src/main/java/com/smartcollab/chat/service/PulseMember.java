package com.smartcollab.chat.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;
import java.util.Map;

/** Campus et nom lus sur auth-service : jamais envoyés par le navigateur. */
@Service
public class PulseMember {
    public record Me(String campus, String name, String niveau, String filiere, String groupe, String avatarUrl) {}

    private final RestTemplate http;
    private final String authUrl;

    public PulseMember(RestTemplate http, @Value("${services.auth-service.url}") String authUrl) {
        this.http = http;
        this.authUrl = authUrl;
    }

    public Me of(String jwt) {
        HttpHeaders h = new HttpHeaders();
        h.setBearerAuth(jwt);
        Map<?, ?> me = http.exchange(authUrl + "/api/v1/users/me", HttpMethod.GET, new HttpEntity<>(h), Map.class).getBody();
        if (me == null || me.get("campus") == null) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Campus introuvable");
        return new Me(String.valueOf(me.get("campus")), me.get("firstName") + " " + me.get("lastName"),
                (String) me.get("niveau"), (String) me.get("filiere"), (String) me.get("groupe"), (String) me.get("avatarUrl"));
    }
}

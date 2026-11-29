package com.smartcollab.admin.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpRequest;
import org.springframework.http.client.ClientHttpRequestExecution;
import org.springframework.http.client.ClientHttpRequestInterceptor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

/** Clients HTTP vers auth-service et student-service : le JWT de l'admin connecté est transmis tel quel. */
@Configuration
public class ClientConfig {

    @Bean("authRestClient")
    public RestClient authRestClient(@Value("${services.auth-service.url}") String baseUrl, ObjectMapper mapper) {
        return build(baseUrl, mapper);
    }

    @Bean("studentRestClient")
    public RestClient studentRestClient(@Value("${services.student-service.url}") String baseUrl, ObjectMapper mapper) {
        return build(baseUrl, mapper);
    }

    @Bean("profRestClient")
    public RestClient profRestClient(@Value("${services.prof-service.url}") String baseUrl, ObjectMapper mapper) {
        return build(baseUrl, mapper);
    }

    private RestClient build(String baseUrl, ObjectMapper mapper) {
        return RestClient.builder()
                .baseUrl(baseUrl)
                .requestInterceptor(forwardJwt())
                // Erreur du service appelé -> même statut + même "message" pour le frontend
                .defaultStatusHandler(status -> status.isError(), (request, response) -> {
                    String message = null;
                    try {
                        Map<?, ?> body = mapper.readValue(response.getBody(), Map.class);
                        Object m = body.get("message");
                        message = m == null ? null : m.toString();
                    } catch (Exception ignored) {
                        // corps vide ou non JSON
                    }
                    throw new ResponseStatusException(response.getStatusCode(), message);
                })
                .build();
    }

    private ClientHttpRequestInterceptor forwardJwt() {
        return (HttpRequest request, byte[] body, ClientHttpRequestExecution execution) -> {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getCredentials() instanceof String jwt) {
                request.getHeaders().setBearerAuth(jwt);
            }
            return execution.execute(request, body);
        };
    }
}

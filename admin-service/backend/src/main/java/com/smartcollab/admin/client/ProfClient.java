package com.smartcollab.admin.client;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.UUID;

/** Appels vers prof-service (base prof_db), par la gateway. */
@Component
public class ProfClient {

    private static final Logger log = LoggerFactory.getLogger(ProfClient.class);

    private final RestClient prof;

    public ProfClient(@Qualifier("profRestClient") RestClient profRestClient) {
        this.prof = profRestClient;
    }

    /** Supprime les projets d'un professeur effacé. Best effort : le compte est déjà supprimé dans auth_db. */
    public void purgeProjects(UUID professorId) {
        try {
            prof.delete().uri("/api/v1/internal/professors/{id}/projects", professorId).retrieve().toBodilessEntity();
        } catch (RuntimeException ex) {
            log.warn("Nettoyage des projets impossible pour {} (prof-service indisponible ?)", professorId, ex);
        }
    }
}

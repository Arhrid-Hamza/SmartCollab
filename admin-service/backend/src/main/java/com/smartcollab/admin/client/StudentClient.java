package com.smartcollab.admin.client;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.UUID;

/** Appels vers student-service (base student_db). */
@Component
public class StudentClient {

    private static final Logger log = LoggerFactory.getLogger(StudentClient.class);

    private final RestClient student;

    public StudentClient(@Qualifier("studentRestClient") RestClient studentRestClient) {
        this.student = studentRestClient;
    }

    /** Supprime les compétences d'un étudiant effacé. Best effort : le compte est déjà supprimé dans auth_db. */
    public void purgeSkills(UUID userId) {
        try {
            student.delete().uri("/api/v1/internal/students/{id}/skills", userId).retrieve().toBodilessEntity();
        } catch (RuntimeException ex) {
            log.warn("Nettoyage des compétences impossible pour {} (student-service indisponible ?)", userId, ex);
        }
    }
}

package com.smartcollab.prof.controller;

import com.smartcollab.prof.service.ProjectService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Appelé par admin-service (JWT ADMIN) quand un professeur est supprimé. */
@RestController
@RequestMapping("/api/v1/internal/professors")
@PreAuthorize("hasRole('ADMIN')")
public class InternalProfessorController {

    private final ProjectService service;

    public InternalProfessorController(ProjectService service) {
        this.service = service;
    }

    @DeleteMapping("/{professorId}/projects")
    public ResponseEntity<Void> purge(@PathVariable UUID professorId) {
        service.purge(professorId);
        return ResponseEntity.noContent().build();
    }
}

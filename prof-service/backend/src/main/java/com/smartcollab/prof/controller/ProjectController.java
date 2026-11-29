package com.smartcollab.prof.controller;

import com.smartcollab.prof.dto.ProjectDto;
import com.smartcollab.prof.dto.ProjectRequest;
import com.smartcollab.prof.dto.StatusRequest;
import com.smartcollab.prof.security.AuthenticatedUser;
import com.smartcollab.prof.service.ProjectService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** Projets des professeurs. L'identité du professeur vient toujours du JWT (jamais du corps de la requête). */
@RestController
@RequestMapping("/api/v1/projects")
public class ProjectController {

    private final ProjectService service;

    public ProjectController(ProjectService service) {
        this.service = service;
    }

    @PostMapping
    @PreAuthorize("hasRole('PROFESSOR')")
    public ResponseEntity<ProjectDto> create(@AuthenticationPrincipal AuthenticatedUser me, @RequestBody ProjectRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(me.userId(), request));
    }

    @GetMapping("/mine")
    @PreAuthorize("hasRole('PROFESSOR')")
    public List<ProjectDto> mine(@AuthenticationPrincipal AuthenticatedUser me) {
        return service.mine(me.userId());
    }

    /** Projets visibles par tout utilisateur connecté (les étudiants y piocheront). */
    @GetMapping("/published")
    public List<ProjectDto> published() {
        return service.published();
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('PROFESSOR')")
    public ProjectDto update(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID id, @RequestBody ProjectRequest request) {
        return service.update(me.userId(), id, request);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('PROFESSOR')")
    public ProjectDto setStatus(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID id, @RequestBody StatusRequest request) {
        return service.setStatus(me.userId(), id, request.status());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('PROFESSOR')")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID id) {
        service.delete(me.userId(), id);
        return ResponseEntity.noContent().build();
    }
}

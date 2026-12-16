package com.smartcollab.student.controller;

import com.smartcollab.student.dto.ProjectTeamDto;
import com.smartcollab.student.dto.ProjectTeamRequest;
import com.smartcollab.student.security.AuthenticatedUser;
import com.smartcollab.student.service.ProjectTeamService;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.RequestParam;

/** Groupes d'un projet : liste, création par un étudiant, suppression par le leader. */
@RestController
@RequestMapping("/api/v1/students/projects/{projectId}/teams")
public class ProjectTeamController {

    private final ProjectTeamService service;

    public ProjectTeamController(ProjectTeamService service) {
        this.service = service;
    }

    /** Étudiant : groupes du projet. Professeur propriétaire du projet : mêmes groupes + campus, année, groupe de classe et nom du projet. */
    @GetMapping
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public List<ProjectTeamDto> list(@PathVariable UUID projectId,
                                     @AuthenticationPrincipal AuthenticatedUser me,
                                     Authentication authentication) {
        if ("PROFESSOR".equals(me.role())) {
            return service.listForProfessor(projectId, (String) authentication.getCredentials());
        }
        return service.list(projectId);
    }

    @PostMapping
    @PreAuthorize("hasRole('STUDENT')")
    @ResponseStatus(HttpStatus.CREATED)
    public ProjectTeamDto create(@PathVariable UUID projectId,
                                 @AuthenticationPrincipal AuthenticatedUser me,
                                 Authentication authentication,
                                 @RequestBody ProjectTeamRequest request) {
        return service.create(projectId, me.userId(), request, (String) authentication.getCredentials());
    }

    @DeleteMapping("/{teamId}")
    @PreAuthorize("hasRole('STUDENT')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID projectId, @PathVariable UUID teamId,
                       @AuthenticationPrincipal AuthenticatedUser me) {
        service.delete(projectId, teamId, me.userId());
    }

    @DeleteMapping
    @PreAuthorize("hasRole('PROFESSOR')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteByProfessor(@PathVariable UUID projectId,
                                  @AuthenticationPrincipal AuthenticatedUser professor,
                                  Authentication authentication,
                                  @RequestParam String name) {
        service.deleteByProfessor(projectId, name, professor.userId(), (String) authentication.getCredentials());
    }
}

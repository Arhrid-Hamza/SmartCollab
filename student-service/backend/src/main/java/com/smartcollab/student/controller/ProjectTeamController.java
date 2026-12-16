package com.smartcollab.student.controller;

import com.smartcollab.student.dto.ProjectTeamDto;
import com.smartcollab.student.dto.ProjectTeamRequest;
import com.smartcollab.student.security.AuthenticatedUser;
import com.smartcollab.student.service.ProjectTeamService;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** Groupes d'un projet : liste, création par un étudiant, suppression par le leader. */
@RestController
@RequestMapping("/api/v1/students/projects/{projectId}/teams")
@PreAuthorize("hasRole('STUDENT')")
public class ProjectTeamController {

    private final ProjectTeamService service;

    public ProjectTeamController(ProjectTeamService service) {
        this.service = service;
    }

    @GetMapping
    public List<ProjectTeamDto> list(@PathVariable UUID projectId) {
        return service.list(projectId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProjectTeamDto create(@PathVariable UUID projectId,
                                 @AuthenticationPrincipal AuthenticatedUser me,
                                 @RequestBody ProjectTeamRequest request) {
        return service.create(projectId, me.userId(), request);
    }

    @DeleteMapping("/{teamId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID projectId, @PathVariable UUID teamId,
                       @AuthenticationPrincipal AuthenticatedUser me) {
        service.delete(projectId, teamId, me.userId());
    }
}

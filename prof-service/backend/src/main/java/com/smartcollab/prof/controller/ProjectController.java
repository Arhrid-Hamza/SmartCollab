package com.smartcollab.prof.controller;

import com.smartcollab.prof.dto.ProjectDto;
import com.smartcollab.prof.dto.ProjectRequest;
import com.smartcollab.prof.dto.StatusRequest;
import com.smartcollab.prof.dto.ApplicationRequest;
import com.smartcollab.prof.dto.ApplicationDecisionRequest;
import com.smartcollab.prof.dto.ApplicationDto;
import com.smartcollab.prof.dto.MilestoneProgressRequest;
import com.smartcollab.prof.dto.ProjectVisitDto;
import com.smartcollab.prof.dto.TeamProjectProgressRequest;
import com.smartcollab.prof.service.ApplicationService;
import com.smartcollab.prof.security.AuthenticatedUser;
import com.smartcollab.prof.service.ProjectService;
import com.smartcollab.prof.service.ProjectVisitService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.http.MediaType;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;

import java.util.List;
import java.util.UUID;

/** Projets des professeurs. L'identité du professeur vient toujours du JWT (jamais du corps de la requête). */
@RestController
@RequestMapping("/api/v1/projects")
public class ProjectController {

    private final ProjectService service;
    private final ApplicationService applications;
    private final ProjectVisitService visits;

    public ProjectController(ProjectService service, ApplicationService applications, ProjectVisitService visits) {
        this.service = service;
        this.applications = applications;
        this.visits = visits;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('PROFESSOR')")
    public ResponseEntity<ProjectDto> create(@AuthenticationPrincipal AuthenticatedUser me,
            @RequestPart("project") ProjectRequest request, @RequestPart(value = "pdf", required = false) MultipartFile pdf) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(me.userId(), request, pdf));
    }

    @GetMapping("/mine")
    @PreAuthorize("hasRole('PROFESSOR')")
    public List<ProjectDto> mine(@AuthenticationPrincipal AuthenticatedUser me, Authentication authentication) {
        return service.mine(me.userId(), (String) authentication.getCredentials());
    }

    /** Projets visibles par tout utilisateur connecté (les étudiants y piocheront). */
    @GetMapping("/published")
    public List<ProjectDto> published() {
        return service.published();
    }

    @PostMapping("/{id}/visit")
    @PreAuthorize("hasRole('STUDENT')")
    public ProjectVisitDto recordVisit(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID id) {
        return visits.record(me.userId(), id);
    }

    @GetMapping("/{id}/visits")
    @PreAuthorize("hasRole('PROFESSOR')")
    public List<ProjectVisitDto> projectVisits(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID id) {
        return visits.forProject(me.userId(), id);
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('PROFESSOR')")
    public ProjectDto update(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID id,
            @RequestPart("project") ProjectRequest request, @RequestPart(value = "pdf", required = false) MultipartFile pdf) {
        return service.update(me.userId(), id, request, pdf);
    }

    @GetMapping("/{id}/pdf")
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public ResponseEntity<ByteArrayResource> descriptionPdf(@AuthenticationPrincipal AuthenticatedUser me,
            Authentication authentication, @PathVariable UUID id) {
        var project = service.descriptionPdf(me.userId(), authentication.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_PROFESSOR")), id);
        if (project.getDescriptionPdf() == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(project.getDescriptionPdfName()).build().toString())
                .body(new ByteArrayResource(project.getDescriptionPdf()));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('PROFESSOR')")
    public ProjectDto setStatus(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID id, @RequestBody StatusRequest request) {
        return service.setStatus(me.userId(), id, request.status());
    }

    @PostMapping("/{id}/mark-assigned")
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public ProjectDto markAssigned(@PathVariable UUID id) {
        return service.markAssigned(id);
    }

    @PostMapping("/{id}/mark-published-if-idle")
    @PreAuthorize("hasRole('PROFESSOR')")
    public ProjectDto markPublishedIfIdle(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID id,
                                          Authentication authentication) {
        return service.markPublishedIfIdle(me.userId(), id, (String) authentication.getCredentials());
    }

    @PostMapping("/{id}/team-progress")
    @PreAuthorize("hasAnyRole('STUDENT', 'PROFESSOR')")
    public ProjectDto syncTeamProgress(@PathVariable UUID id, @RequestBody TeamProjectProgressRequest request) {
        return service.syncTeamProgress(id, request);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('PROFESSOR')")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID id) {
        service.delete(me.userId(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/applications/mine")
    @PreAuthorize("hasRole('STUDENT')")
    public List<ApplicationDto> myApplications(@AuthenticationPrincipal AuthenticatedUser me) {
        return applications.mine(me.userId());
    }

    @PatchMapping("/applications/{applicationId}/milestones")
    @PreAuthorize("hasRole('STUDENT')")
    public ApplicationDto updateMilestone(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID applicationId,
            @RequestBody MilestoneProgressRequest request) {
        return applications.updateMilestone(me.userId(), applicationId, request);
    }

    @PostMapping("/{projectId}/applications")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<ApplicationDto> apply(@AuthenticationPrincipal AuthenticatedUser me, Authentication authentication,
                                                @PathVariable UUID projectId, @RequestBody(required = false) ApplicationRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(applications.apply(me, projectId, request, (String) authentication.getCredentials()));
    }

    @GetMapping("/{projectId}/applications")
    @PreAuthorize("hasRole('PROFESSOR')")
    public List<ApplicationDto> projectApplications(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID projectId) {
        return applications.forProject(me.userId(), projectId);
    }

    @GetMapping("/{id}/ownership")
    @PreAuthorize("hasRole('PROFESSOR')")
    public ResponseEntity<Void> verifyProjectOwnership(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID id) {
        service.assertOwned(me.userId(), id);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{projectId}/applications/{applicationId}")
    @PreAuthorize("hasRole('PROFESSOR')")
    public ResponseEntity<Void> removeTeam(@AuthenticationPrincipal AuthenticatedUser me, Authentication authentication,
            @PathVariable UUID projectId, @PathVariable UUID applicationId) {
        applications.removeTeam(me.userId(), projectId, applicationId, (String) authentication.getCredentials());
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/applications/{applicationId}/decision")
    @PreAuthorize("hasRole('PROFESSOR')")
    public ApplicationDto decide(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID applicationId, @RequestBody ApplicationDecisionRequest request) {
        return applications.decide(me.userId(), applicationId, request);
    }
}

package com.smartcollab.prof.service;

import com.smartcollab.prof.dto.ProjectVisitDto;
import com.smartcollab.prof.model.ApplicationStatus;
import com.smartcollab.prof.model.ProjectStatus;
import com.smartcollab.prof.model.ProjectVisit;
import com.smartcollab.prof.repository.ProjectApplicationRepository;
import com.smartcollab.prof.repository.ProjectRepository;
import com.smartcollab.prof.repository.ProjectVisitRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@Service
@Transactional
public class ProjectVisitService {
    private final ProjectRepository projects;
    private final ProjectApplicationRepository applications;
    private final ProjectVisitRepository visits;

    public ProjectVisitService(ProjectRepository projects, ProjectApplicationRepository applications, ProjectVisitRepository visits) {
        this.projects = projects;
        this.applications = applications;
        this.visits = visits;
    }

    public ProjectVisitDto record(UUID studentId, UUID projectId) {
        var project = projects.findById(projectId).orElseThrow(() -> missing());
        boolean assignedMember = applications.findByProjectIdOrderBySubmittedAtAsc(projectId).stream()
                .anyMatch(application -> application.getStatus() == ApplicationStatus.APPROVED && application.getMemberIds().contains(studentId));
        boolean accessibleStatus = project.getStatus() == ProjectStatus.PUBLISHED
                || project.getStatus() == ProjectStatus.ASSIGNED
                || project.getStatus() == ProjectStatus.COMPLETED;
        if (!accessibleStatus && !assignedMember) throw missing();
        ProjectVisit visit = visits.findByProjectIdAndStudentId(projectId, studentId)
                .orElseGet(() -> { ProjectVisit created = new ProjectVisit(); created.setProjectId(projectId); created.setStudentId(studentId); return created; });
        visit.touch();
        return toDto(visits.save(visit));
    }

    @Transactional(readOnly = true)
    public java.util.List<ProjectVisitDto> forProject(UUID professorId, UUID projectId) {
        projects.findByIdAndProfessorId(projectId, professorId).orElseThrow(() -> missing());
        return visits.findByProjectId(projectId).stream().map(this::toDto).toList();
    }

    private ProjectVisitDto toDto(ProjectVisit visit) {
        return new ProjectVisitDto(visit.getProjectId(), visit.getStudentId(), visit.getLastVisitedAt());
    }

    private ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Projet introuvable.");
    }
}

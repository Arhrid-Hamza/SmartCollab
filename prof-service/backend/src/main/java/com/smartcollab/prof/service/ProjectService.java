package com.smartcollab.prof.service;

import com.smartcollab.prof.dto.ProjectDto;
import com.smartcollab.prof.dto.ProjectRequest;
import com.smartcollab.prof.model.Project;
import com.smartcollab.prof.model.ProjectStatus;
import com.smartcollab.prof.repository.ProjectRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@Service
@Transactional
public class ProjectService {

    private final ProjectRepository projects;

    public ProjectService(ProjectRepository projects) {
        this.projects = projects;
    }

    @Transactional(readOnly = true)
    public List<ProjectDto> mine(UUID professorId) {
        return projects.findByProfessorIdOrderByCreatedAtDesc(professorId).stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public List<ProjectDto> published() {
        return projects.findByStatusOrderByCreatedAtDesc(ProjectStatus.PUBLISHED).stream().map(this::toDto).toList();
    }

    public ProjectDto create(UUID professorId, ProjectRequest r) {
        Project p = new Project();
        p.setProfessorId(professorId);
        apply(p, r);
        return toDto(projects.save(p));
    }

    public ProjectDto update(UUID professorId, UUID id, ProjectRequest r) {
        Project p = owned(professorId, id);
        apply(p, r);
        return toDto(projects.save(p));
    }

    public ProjectDto setStatus(UUID professorId, UUID id, String status) {
        Project p = owned(professorId, id);
        p.setStatus(parseStatus(status));
        return toDto(projects.save(p));
    }

    public void delete(UUID professorId, UUID id) {
        projects.delete(owned(professorId, id));
    }

    /** Appelé quand le compte du professeur est supprimé (admin-service). */
    public void purge(UUID professorId) {
        projects.deleteByProfessorId(professorId);
    }

    // ------------------------------------------------------------------

    private Project owned(UUID professorId, UUID id) {
        // un professeur ne voit / ne modifie que ses propres projets
        return projects.findByIdAndProfessorId(id, professorId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Projet introuvable."));
    }

    private void apply(Project p, ProjectRequest r) {
        String title = r.title() == null ? "" : r.title().trim();
        if (title.isEmpty() || title.length() > 200) {
            throw bad("Le titre est requis (200 caractères maximum).");
        }
        if (r.description() != null && r.description().length() > 10_000) {
            throw bad("La description est trop longue (10 000 caractères maximum).");
        }
        if (r.minTeamSize() == null || r.minTeamSize() <= 0) {
            throw bad("La taille minimale de l'équipe doit être supérieure à 0.");
        }
        if (r.maxTeamSize() == null || r.maxTeamSize() < r.minTeamSize()) {
            throw bad("La taille maximale de l'équipe doit être supérieure ou égale à la taille minimale.");
        }
        String year = r.academicYear() == null ? "" : r.academicYear().trim();
        if (year.isEmpty() || year.length() > 20) {
            throw bad("L'année universitaire est requise (ex. 2026-2027).");
        }
        p.setTitle(title);
        p.setDescription(r.description() == null ? null : r.description().trim());
        p.setMinTeamSize(r.minTeamSize());
        p.setMaxTeamSize(r.maxTeamSize());
        p.setAcademicYear(year);
        p.setSubmissionDeadline(r.submissionDeadline());
        p.setStatus(r.status() == null || r.status().isBlank() ? (p.getStatus() == null ? ProjectStatus.DRAFT : p.getStatus()) : parseStatus(r.status()));
    }

    private ProjectStatus parseStatus(String value) {
        try {
            return ProjectStatus.valueOf(value == null ? "" : value.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw bad("Statut invalide (DRAFT, PUBLISHED, ASSIGNED, COMPLETED ou ARCHIVED).");
        }
    }

    private ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private ProjectDto toDto(Project p) {
        return new ProjectDto(p.getId(), p.getTitle(), p.getDescription(), p.getProfessorId(), p.getStatus(),
                p.getMinTeamSize(), p.getMaxTeamSize(), p.getAcademicYear(), p.getSubmissionDeadline(),
                p.getCreatedAt(), p.getUpdatedAt());
    }
}
